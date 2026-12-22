import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Locator, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const STEP = process.env.STEP ?? 'all';
const EXT = process.env.FRAME_EXT ?? 'tsx';
mkdirSync(SHOTS, { recursive: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'boards-frames-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('pid', app.process().pid);
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.on('console', (m) => m.text().startsWith('DBG') && console.log(m.text()));
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);

  return { app, page };
}

const boardDir = () => join(project, '.feega/boards');
const frameFile = () => {
  const dir = readdirSync(boardDir()).map((one) => join(boardDir(), one)).find((one) => readdirSync(one).some((name) => name.endsWith(`.${EXT}`)))!;
  const name = readdirSync(dir).find((one) => one.endsWith(`.${EXT}`))!;

  return join(dir, name);
};

const { app, page } = await launch();
const world = () => page.locator('[data-scale] .world').first().evaluate((el) => (el as HTMLElement).style.transform);
const centre = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

try {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  await page.locator('[data-testid=board-new]').click();
  await page.locator('[data-testid=board-canvas]').waitFor();
  await page.waitForTimeout(800);
  await page.locator('[data-testid=board-add-frame]').click();
  await page.locator('[data-testid=board-frame-preset][data-preset=post]').click();
  const frame = page.locator('[data-testid=canvas-frame]').first();
  await frame.waitFor();
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForFunction(() => document.querySelector('[data-testid=canvas-frame]')?.getAttribute('data-live') === 'true', null, { timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(3000);
  check(existsSync(frameFile()), `the frame is a file in the board folder: ${frameFile()}`);
  await frame.locator('iframe').waitFor({ timeout: 30000 });
  check((await frame.locator('iframe').count()) === 1, 'the frame renders its code in an iframe from the dev server');
  await page.screenshot({ path: join(SHOTS, 'frame-1-added.png') });

  const at = await centre(frame);
  const before = await world();
  await page.mouse.move(at.x, at.y);
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(300);
  check(before !== (await world()), 'wheel pans with the pointer over the frame');
  const mid = await world();
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -160);
  await page.keyboard.up('Control');
  await page.waitForTimeout(300);
  check(mid !== (await world()), 'pinch zoom works with the pointer over the frame');

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  const again = await centre(frame);
  await page.mouse.click(again.x, again.y);
  await page.waitForTimeout(300);
  console.log('halos', await page.locator('[data-testid=board-frame-halo]').count(), await page.locator('[data-testid=board-frame-halo].on').count());
  check((await page.locator('[data-testid=board-frame-halo].on').count()) === 1, 'a click selects the frame');

  await page.mouse.dblclick(again.x, again.y);
  await page.waitForTimeout(500);
  const box = (await frame.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.8);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(SHOTS, 'frame-2-inside.png') });
  check((await page.locator('[data-testid=board-frame-pick]').count()) === 1, 'a click inside selects a code element');

  const source = () => readFileSync(frameFile(), 'utf8');
  await page.mouse.dblclick(box.x + box.width * 0.2, box.y + box.height * 0.8);
  await page.waitForTimeout(800);
  await page.keyboard.press('Meta+a');
  await page.keyboard.type('Launch week');
  await page.waitForTimeout(300);
  await page.locator('[data-testid=right-bar]').getByText('Style', { exact: true }).first().click();
  await page.waitForTimeout(2500);
  check(source().includes('Launch week'), 'a text changed in the frame lands in its source file');
  await page.screenshot({ path: join(SHOTS, 'frame-3-text.png') });

  const bar = page.locator('[data-testid=right-bar]');
  await page.mouse.move(1270, 520);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, 'frame-4-props.png') });

  await bar.evaluate((el) => [...el.querySelectorAll('input')].find((i) => /^#[0-9a-f]{6}$/i.test(i.value))?.setAttribute('data-probe', 'colour'));
  const colour = bar.locator('[data-probe=colour]');
  await colour.click({ clickCount: 3 });
  await page.keyboard.type('#2F6BFF');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  const boardFiles = () => { const dir = join(boardDir(), readdirSync(boardDir()).find((one) => existsSync(join(boardDir(), one, 'board.json')))!); return readdirSync(dir).filter((n) => n.endsWith(`.${EXT}`) || n.endsWith(".css")).map((n) => readFileSync(join(dir, n), 'utf8')).join('\n'); };
  check(/#2f6bff/i.test(boardFiles()), 'a colour changed from Properties lands in the source files of the frame');

  const layoutOf = () => JSON.parse(readFileSync(join(boardDir(), readdirSync(boardDir()).find((one) => existsSync(join(boardDir(), one, 'board.json')))!, 'board.json'), 'utf8')).items as { kind: string; w: number; h: number; source: string; name?: string }[];
  await page.locator('[data-testid=board-add-frame]').click();
  await page.locator('[data-testid=board-frame-w]').fill('800');
  await page.locator('[data-testid=board-frame-h]').fill('600');
  await page.locator('[data-testid=board-frame-custom-add]').click();
  await page.waitForTimeout(1500);
  check(layoutOf().some((item) => item.kind === 'frame' && item.w === 800 && item.h === 600), 'a custom W x H adds a frame of that size');

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  const small = page.locator('[data-testid=canvas-frame]').nth(1);
  const smallBox = (await small.boundingBox())!;
  await page.mouse.click(smallBox.x + smallBox.width / 2, smallBox.y + smallBox.height / 2);
  await page.waitForTimeout(600);
  await page.locator('[data-field=frame-width]').fill('1200');
  await page.locator('[data-field=frame-height]').fill('630');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  const resized = layoutOf().find((item) => item.w === 1200 && item.h === 630);
  check(Boolean(resized), 'the size of an existing frame changes from Properties');
  const smallSource = resized ? readFileSync(join(boardDir(), readdirSync(boardDir()).find((one) => existsSync(join(boardDir(), one, 'board.json')))!, resized.source), 'utf8') : '';
  check(/width: 1200(px)?[,;]\s*height: 630/.test(smallSource), 'the code of the frame states the new size');
  await page.screenshot({ path: join(SHOTS, 'frame-6-resized.png') });
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  const firstBox = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
  await page.mouse.click(firstBox.x + firstBox.width / 2, firstBox.y + firstBox.height / 2);
  await page.waitForTimeout(400);

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  await page.locator('[data-testid=board-export]').click();
  await page.locator('[data-testid=board-export-1]').click();
  await page.waitForTimeout(1200);
  await page.locator('[data-testid=board-export]').click();
  await page.locator('[data-testid=board-export-2]').click();
  await page.waitForTimeout(6000);
  const exportsDir = join(boardDir(), readdirSync(boardDir()).find((one) => existsSync(join(boardDir(), one, 'exports')))!, 'exports');
  const sizeOfPng = (name: string) => {
    const buf = readFileSync(join(exportsDir, name));

    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  };
  const names = readdirSync(exportsDir);
  console.log('exports', names.map((n) => n + JSON.stringify(sizeOfPng(n))).join(' '));
  check(names.some((n) => n.endsWith('@1x.png')) && names.some((n) => n.endsWith('@2x.png')), 'PNG exports at 1x and 2x are written');
  await page.screenshot({ path: join(SHOTS, 'frame-5-after-colour.png') });

  if (STEP === 'probe') {
    console.log(await page.evaluate(() => document.body.innerText.slice(0, 600)));
  }


  const treeRow = page.locator('[data-testid=board-items] [role=treeitem]').first();
  check(((await treeRow.innerText()) ?? '').includes('Headline'), 'a new frame is named after its main heading in the tree');
  await treeRow.dblclick();
  await page.locator('[data-testid=frame-rename]').first().fill('Launch poster');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  check(layoutOf().some((item) => item.name === 'Launch poster'), 'a double-click in the tree renames the frame');
  await page.locator('[data-testid=label-name]').first().dispatchEvent('dblclick');
  await page.locator('[data-testid=label-rename]').fill('Second name');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  check(layoutOf().some((item) => item.name === 'Second name'), 'a double-click on the label above a frame renames it');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check((await page.locator('[data-testid=right-bar]').innerText()).includes('did not load') === false, 'the right bar does not say the page did not load on a board');
  check((await page.locator('[data-testid=board-state]').count()) === 1, 'the right bar shows the state of the board when nothing is selected');
  await app.close();
  const again2 = await launch();
  await again2.page.locator('[data-testid=flows-mode]').click();
  await again2.page.locator('[data-testid=board-row]').first().click();
  const inner = again2.page.frameLocator('[data-testid=canvas-frame] iframe').first();
  await inner.getByText('Launch week').waitFor({ timeout: 40000 }).then(() => check(true, 'the edited frame is still there after a restart'), () => check(false, 'the edited frame is still there after a restart'));
  await again2.page.waitForTimeout(1500);
  await again2.page.screenshot({ path: join(SHOTS, 'frame-6-after-restart.png') });
  await again2.app.close().catch(() => undefined);
} finally {
  await app.close().catch(() => undefined);
}

void readFileSync;
console.log(failures.length ? `FAILED: ${failures.join('; ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
