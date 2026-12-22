import { insideFrame } from '../../npx/test/aim.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    { id: 'phone', x: 0, w: 390, h: 844, content: view('/', 'phone', 0, []) },
    { id: 'menu', x: 470, w: 390, h: 844, content: view('/', 'phone', 0, [click('Menu')]) },
    { id: 'desk', x: 940, w: 1280, h: 800, content: view('/', 'desktop', 0, []) }
  ];
  defs.forEach((one) => writeFileSync(join(boardDir, `${one.id}.json`), one.content));
  writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Inner', items: defs.map((one) => ({ id: one.id, kind: 'view', x: one.x, y: 0, w: one.w, h: one.h, author: null, source: `${one.id}.json` })) }));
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
  await page.locator('[data-testid=boards-list] >> text=Inner').first().click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(SETTLE_MS);

  return { app, page };
}

const stateOf = (frame: Frame) => frame.evaluate(() => [document.body.innerText, Math.round(window.scrollY), !!document.querySelector('.drawer')] as const);

const HOME = join(project, 'src/pages/Home.tsx');
const ORIGINAL_HOME = readFileSync(HOME, 'utf8').replace("import styles from './Home.module.css';\n", '').replace('className={styles.homeH1}', '');
writeFileSync(HOME, ORIGINAL_HOME.replace('<h1 >', '<h1>'));
rmSync(join(project, 'src/pages/Home.module.css'), { force: true });
const NEW_TEXT = 'Acme makes inner edits';
const COLOR = '#12a05c';
const phoneFrames = (page: Page) => page.frames().filter((one) => one !== page.mainFrame() && isEditorUrl(one.url()));
const read = (one: Frame) => one.evaluate(() => [innerWidth, document.querySelector('h1')?.textContent ?? '', document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')!).color : '', !!document.querySelector('.drawer'), Math.round(scrollY)] as const).catch(() => null);

let { app, page } = await launch();
try {
  const before = (await Promise.all(phoneFrames(page).map(read))).filter(Boolean);
  console.log('before', JSON.stringify(before));
  const tile = page.locator('[data-testid=board-canvas] [data-key=phone]').first();
  const box = (await tile.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(2500);
  const h1 = await insideFrame(page, tile.locator('iframe').first()).locator('h1').first().boundingBox();
  check(!!h1, 'heading found inside the phone view');
  await page.mouse.click(h1!.x + 8, h1!.y + h1!.height / 2);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS, 'view-inner-selected.png') });
  await page.mouse.dblclick(h1!.x + 8, h1!.y + h1!.height / 2);
  await page.waitForTimeout(800);
  const flags = await Promise.all(phoneFrames(page).map((one) => one.evaluate(() => !!document.querySelector('[contenteditable]')).catch(() => false)));
  const flags2 = await Promise.all(phoneFrames(page).map((one) => one.evaluate(() => !!document.querySelector('[contenteditable]')).catch(() => false)));
  const typing = phoneFrames(page)[flags2.indexOf(true)];
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].focus());
  await page.bringToFront();
  await page.keyboard.type(NEW_TEXT, { delay: 30 });
  console.log('typed', await typing.evaluate(() => document.querySelector('h1')?.textContent));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(SHOTS, 'inner-typing.png') });
  await page.locator('[data-testid=right-bar]').getByText('Style', { exact: true }).first().click();
  await page.waitForTimeout(3000);
  const trigger = page.getByLabel('Edit fill').first();
  await trigger.scrollIntoViewIfNeeded();
  check((await trigger.count()) > 0, 'colour row in the Properties bar');
  await trigger.click();
  const hex = page.locator('[data-testid=colour-picker] input.hex').first();
  await hex.fill(COLOR);
  await hex.press('Enter');
  await hex.blur();
  await page.getByText('Style', { exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.waitForTimeout(4000);
  const source = readFileSync(HOME, 'utf8');
  console.log(source);
  const css = existsSync(join(project, 'src/pages/Home.module.css')) ? readFileSync(join(project, 'src/pages/Home.module.css'), 'utf8') : '';
  console.log(css);
  check(source.includes(NEW_TEXT), 'the text landed in the source');
  check(/@media/.test(css + source) && (css + source).includes('12a05c'), 'the colour landed in a breakpoint of the phone width');
  const after = (await Promise.all(phoneFrames(page).map(read))).filter(Boolean) as (readonly [number, string, string, boolean, number])[];
  console.log('after', JSON.stringify(after));
  check(after.filter((one) => one[1] === NEW_TEXT).length >= 3, 'every view of the page shows the new text');
  check(after.some((one) => one[0] < 500 && one[3]), 'the menu view kept its menu open');
  check(after.some((one) => one[0] > 1000 && one[2] !== 'rgb(18, 160, 92)'), 'the desktop view did not take the phone colour');
  await page.screenshot({ path: join(SHOTS, 'view-inner-edited.png') });
} finally {
  console.log(failures.length ? `FAILED ${failures.length}` : 'ALL OK');
  await app.close().catch(() => undefined);
}
