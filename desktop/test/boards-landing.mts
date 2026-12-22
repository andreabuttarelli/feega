import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Frame, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const SETTLE_MS = 25000;
mkdirSync(SHOTS, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'bv-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const boardDir = join(project, '.feega/boards/states');
const view = (route: string, device: string, scroll: number, steps: object[]) => JSON.stringify({ route, device, scroll: { top: scroll, inner: [] }, steps });
const click = (name: string) => ({ kind: 'click', label: `Click '${name}'`, src: null, name });

function seed() {
  rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
  mkdirSync(boardDir, { recursive: true });
  const defs = [
    { id: 'home', x: 0, w: 1280, h: 800, content: view('/', 'desktop', 0, []) },
    { id: 'pricing', x: 1360, w: 390, h: 844, content: view('/', 'phone', 7620, []) },
    { id: 'menu', x: 1830, w: 390, h: 844, content: view('/', 'phone', 0, [click('Menu')]) }
  ];
  defs.forEach((one) => writeFileSync(join(boardDir, `${one.id}.json`), one.content));
  writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Landing', items: defs.map((one) => ({ id: one.id, kind: 'view', x: one.x, y: 0, w: one.w, h: one.h, author: null, source: `${one.id}.json` })) }));
}

seed();

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  await page.locator('[data-testid=boards-list] >> text=Landing').first().click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(SETTLE_MS);

  return { app, page };
}

const stateOf = (frame: Frame) => frame.evaluate(() => [document.body.innerText, Math.round(window.scrollY), !!document.querySelector('.drawer')] as const);

async function verify(page: Page, tag: string) {
  const frames = page.frames().filter((frame) => isEditorUrl(frame.url()) && frame !== page.mainFrame());
  const states = await Promise.all(frames.map((frame) => frame.evaluate(() => [innerWidth, Math.round(scrollY), !!document.querySelector('details.sx-menu[open]'), document.body.innerText.includes('Pricing') || document.body.innerText.toLowerCase().includes('pricing')] as const).catch(() => null)));
  console.log(tag, JSON.stringify(states));
  check(states.some((one) => one && one[0] >= 1000 && one[1] === 0), `${tag}: desktop home at top`);
  check(states.some((one) => one && one[0] < 500 && one[1] > 5000), `${tag}: phone scrolled to pricing`);
  check(states.some((one) => one && one[0] < 500 && one[2]), `${tag}: phone menu open`);
}

let { app, page } = await launch();
try {
  await verify(page, 'first open');
  await page.screenshot({ path: join(SHOTS, 'view-landing.png') });
  await app.close();
  ({ app, page } = await launch());
  await verify(page, 'after restart');
} finally {
  console.log(failures.length ? `FAILED ${failures.length}` : 'ALL OK');
  await app.close().catch(() => undefined);
}
