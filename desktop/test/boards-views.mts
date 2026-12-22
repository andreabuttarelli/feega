import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Frame, type Page } from 'playwright';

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
    { id: 'plain', x: 0, w: 390, h: 844, content: view('/pricing', 'phone', 0, []) },
    { id: 'yearly', x: 470, w: 390, h: 844, content: view('/pricing', 'phone', 900, [click('Yearly')]) },
    { id: 'menu', x: 940, w: 390, h: 844, content: view('/pricing', 'phone', 0, [click('Menu')]) },
    { id: 'broken', x: 1410, w: 390, h: 844, content: view('/pricing', 'phone', 0, [click('Nope')]) },
    { id: 'held', x: 1880, w: 390, h: 844, content: view('/contact', 'phone', 0, [{ kind: 'submit', label: "Submit 'Send message'", src: null, name: 'Send message' }]) }
  ];
  defs.forEach((one) => writeFileSync(join(boardDir, `${one.id}.json`), one.content));
  writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'States', items: defs.map((one) => ({ id: one.id, kind: 'view', x: one.x, y: 0, w: one.w, h: one.h, author: null, source: `${one.id}.json` })) }));
}

seed();

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  await page.locator('[data-testid=boards-list] >> text=States').first().click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(SETTLE_MS);

  return { app, page };
}

const stateOf = (frame: Frame) => frame.evaluate(() => [document.body.innerText, Math.round(window.scrollY), !!document.querySelector('.drawer')] as const);

async function verify(page: Page, tag: string) {
  const found: Record<string, readonly [string, number, boolean]> = {};
  for (const one of page.frames().filter((frame) => frame.url().includes('/pricing'))) {
    const state = await stateOf(one);
    found[state[1] > 100 ? 'yearly' : state[2] ? 'menu' : state[0].includes('90 / year') ? 'yearlyTop' : 'plain'] = state;
  }
  check(!!found.yearly && found.yearly[0].includes('90 / year'), `${tag}: scrolled view with Yearly clicked`);
  check(!!found.menu, `${tag}: menu view has the drawer open`);
  check(!!found.plain && found.plain[1] === 0 && !found.plain[2], `${tag}: plain view untouched`);
  const notes = await page.locator('[data-testid=board-view-note]').allTextContents();
  console.log(notes);
  check(notes.some((one) => one.includes('could not run')), `${tag}: failed step named on its item`);
  check(notes.some((one) => one.includes('Stopped before step 1')), `${tag}: submit step held`);
}

let { app, page } = await launch();
try {
  await verify(page, 'first open');
  await page.screenshot({ path: join(SHOTS, 'view-three-states.png') });
  await page.screenshot({ path: join(SHOTS, 'view-failed-step.png') });
  await app.close();
  ({ app, page } = await launch());
  await verify(page, 'after restart');
} finally {
  console.log(failures.length ? `FAILED ${failures.length}` : 'ALL OK');
  await app.close().catch(() => undefined);
}
