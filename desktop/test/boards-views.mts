import { existsSync, mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
const freshUserData = () => {
  const dir = mkdtempSync(join(tmpdir(), 'bv-'));
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

  return dir;
};
const userData = freshUserData();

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

enum Wait {Settled, Quick}

async function launch(wait = Wait.Settled, dir = userData) {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + dir, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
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
  await page.locator('[data-testid=boards-list] >> text=States').first().click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.locator('[data-testid=board-fit]').click();
  wait === Wait.Settled && (await page.waitForTimeout(SETTLE_MS));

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

const saved = (id: string) => JSON.parse(readFileSync(join(boardDir, `${id}.json`), 'utf8'));
const boardFile = () => JSON.parse(readFileSync(join(boardDir, 'board.json'), 'utf8'));
const tile = (page: Page, id: string) => page.locator(`[data-testid=board-canvas] [data-key=${id}]`);

async function states(page: Page) {
  const sends: string[] = [];
  page.on('request', (request) => request.url().includes('__never-sent') && sends.push(request.method()));

  await tile(page, 'plain').locator('button.hit').click();
  await page.locator('[data-testid=board-view-use]').click();
  const inner = await (await tile(page, 'plain').locator('iframe').elementHandle())!.contentFrame();
  await inner!.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Yearly')!.click());
  await page.locator('[data-testid=board-view-save]').click();
  await page.waitForTimeout(1500);
  check(saved('plain').steps.some((step: { name: string }) => step.name === 'Yearly'), 'Save this state wrote the click into the view file');
  await page.locator('[data-testid=board-view-done]').click();
  check((await page.locator('[data-testid=board-view-use]').count()) === 1, 'Done goes back to Use the app');

  await page.locator('[data-testid=board-view-reset]').click();
  await page.waitForTimeout(8000);
  const again = page.frames().filter((frame) => frame.url().includes('/pricing'));
  const texts = await Promise.all(again.map((frame) => frame.evaluate(() => document.body.innerText)));
  check(texts.filter((text) => text.includes('90 / year')).length >= 2, 'Reset replays the saved state again');

  await tile(page, 'held').locator('button.hit').click();
  check(sends.length === 0, 'nothing is submitted before Run it');
  await page.screenshot({ path: join(SHOTS, 'view-held-step.png') });
  await page.locator('[data-testid=board-view-run-held]').click();
  await page.waitForTimeout(6000);
  check(sends.length === 1, `Run it submits once (${sends.length})`);
  await page.waitForTimeout(6000);
  check(sends.length === 1, 'and not again later');
  check((await page.locator('[data-testid=board-view-note][data-phase=held]').count()) === 0, 'the held note is gone after Run it');

  await tile(page, 'yearly').locator('.label-text').dblclick();
  await page.locator('[data-testid=label-rename]').fill('Yearly pricing');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  check(boardFile().items.find((one: { id: string }) => one.id === 'yearly').name === 'Yearly pricing', 'double-click on the label renames the view');

  await page.locator('.tree-row', { hasText: 'Yearly pricing' }).first().dblclick().catch(() => undefined);
  const row = page.locator('[data-testid=frame-rename]');
  const open = (await row.count()) > 0;
  open && (await row.fill('Yearly tree'));
  open && (await page.keyboard.press('Enter'));
  await page.waitForTimeout(1200);
  check(open && boardFile().items.find((one: { id: string }) => one.id === 'yearly').name === 'Yearly tree', 'double-click in the tree renames the view');
}

let { app, page } = await launch();
try {
  await verify(page, 'first open');
  await page.screenshot({ path: join(SHOTS, 'view-three-states.png') });
  await page.screenshot({ path: join(SHOTS, 'view-failed-step.png') });
  await app.close();
  ({ app, page } = await launch(Wait.Quick));
  await page.waitForTimeout(2500);
  const pictured = await page.locator('[data-testid=canvas-frame][data-snap=true]').count();
  check(pictured >= 4, `after restart ${pictured} of 5 views show a picture at once`);
  await page.screenshot({ path: join(SHOTS, 'view-after-restart.png') });
  await app.close();
  ({ app, page } = await launch(Wait.Settled, freshUserData()));
  await states(page);
} finally {
  console.log(failures.length ? `FAILED ${failures.length}: ${failures.join(' | ')}` : 'ALL OK');
  await app.close().catch(() => undefined);
}
