import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = process.env.ELECTRON ?? createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const NAMES = (process.env.NAMES ?? 'PitchViewer,NaturalButton,NaturalCard,SiteFooter,VhHero,CqCard').split(',');
const TAG = process.env.TAG ?? 'after';
const FEEGA_HOME = process.env.FEEGA_HOME!;
mkdirSync(SHOTS, { recursive: true });
rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'board-area-user-'));
mkdirSync(userData, { recursive: true });
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true }));

const probes: string[] = [];
const report: Record<string, unknown>[] = [];
const isEditor = (url: string) => /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url) && !url.includes('__feega');

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_HOME, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('pid', app.process().pid);
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 160 && !page; i++) {
    page = app.context().pages().find((one) => isEditor(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.on('framenavigated', (frame) => frame.url().includes('probe=1') && probes.push(frame.url().slice(-60)));
  page.on('pageerror', (error) => console.log('pageerror', error.stack?.split('\n').slice(0, 6).join(' | ')));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  for (const id of ['onboarding-skip', 'onboarding-close', 'onboarding-sign-in-later', 'onboarding-cancel']) {
    await page.locator(`[data-testid=${id}]`).first().click({ timeout: 1500 }).catch(() => undefined);
    await page.waitForTimeout(400);
  }
  await page.keyboard.press('Escape');

  return { app, page };
}

const dir = () => join(project, '.feega/boards');
const boardDirs = () => readdirSync(dir()).filter((one) => existsSync(join(dir(), one, 'board.json')));
type Item = { id: string; kind: string; source: string; x: number; y: number; w: number; h: number };
const itemsOf = (board: string) => (JSON.parse(readFileSync(join(dir(), board, 'board.json'), 'utf8')).items as Item[]).filter((one) => one.kind === 'component');
const specOf = (board: string) => JSON.parse(readFileSync(join(dir(), board, itemsOf(board)[0].source), 'utf8'));

async function percent(page: Page) {
  return Number((await page.locator('[data-testid=canvas-percent]').innerText()).replace('%', ''));
}

async function zoomTo(page: Page, target: number) {
  for (let i = 0; i < 14 && Math.abs((await percent(page)) - target) > 3; i++) {
    const now = await percent(page);
    await page.keyboard.press(now < target ? '+' : '-');
    await page.waitForTimeout(400);
  }
}

async function inside(page: Page) {
  const frame = page.frames().filter((one) => one.url().includes('__feega/mount') && one.url().includes('row=1') && !one.url().includes('probe=1'))[0];

  return frame ? frame.evaluate(() => ({ vw: innerWidth, vh: innerHeight, text: document.body.innerText.slice(0, 40) })).catch(() => null) : null;
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
}

let { app, page } = await launch();

try {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();

  for (const name of NAMES) {
    const row: Record<string, unknown> = { name };
    try {
      await page.locator('[data-testid=board-new]').click();
      await page.locator('[data-testid=board-canvas]').waitFor();
      await page.waitForTimeout(800);
      await page.locator('[data-testid=board-add-component]').click();
      await page.locator('[data-testid=board-component-search]').fill(name);
      const option = page.locator(`[data-testid=board-component-option][data-name=${name}]`).first();
      await option.waitFor({ timeout: 30000 });
      await option.click();
      await page.locator('[data-testid=component-item-bar]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(9000);
      const board = boardDirs().sort().at(-1)!;
      row.board = board;
      const landed = itemsOf(board)[0];
      row.landed = { w: landed.w, h: landed.h };
      row.landedInside = await inside(page);
      row.areaLanded = specOf(board).area ?? null;
      await zoomTo(page, 100);
      await shot(page, `${name}-landed`);

      const se = page.locator('[data-testid=component-handles] [data-grip=se]');
      await se.waitFor({ timeout: 10000 });
      const box = (await se.boundingBox())!;
      const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 120, from.y + 90, { steps: 6 });
      row.duringInside = await inside(page);
      await page.mouse.move(from.x + 240, from.y + 180, { steps: 6 });
      await page.waitForTimeout(500);
      await page.mouse.up();
      await page.waitForTimeout(2500);
      const enlarged = itemsOf(board)[0];
      row.enlarged = { w: enlarged.w, h: enlarged.h };
      row.areaEnlarged = specOf(board).area ?? null;
      row.enlargedInside = await inside(page);
      await shot(page, `${name}-enlarged`);

      await page.keyboard.press('Meta+z');
      await page.waitForTimeout(2500);
      const undone = itemsOf(board)[0];
      row.undone = { w: undone.w, h: undone.h, area: specOf(board).area ?? null };
      await shot(page, `${name}-undone`);
      await page.keyboard.press('Meta+Shift+z');
      await page.waitForTimeout(2500);

      for (const target of [25, 100, 200]) {
        await zoomTo(page, target);
        row[`z${target}`] = await percent(page);
        await shot(page, `${name}-z${target}`);
      }
      await zoomTo(page, 100);
    } catch (error) {
      row.error = String(error).slice(0, 300);
    }
    row.probesSoFar = probes.length;
    row.probeFramesLeft = page.frames().filter((one) => one.url().includes('probe=1')).length;
    report.push(row);
    console.log(JSON.stringify(row));
  }

  await app.close();
  ({ app, page } = await launch());
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  const rows = page.locator('[data-testid=board-row]');
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    await rows.nth(i).click();
    await page.waitForTimeout(9000);
    await shot(page, `reopen-${i}`);
  }
  console.log('reopened', count, 'probes in total', probes.length, 'left', page.frames().filter((one) => one.url().includes('probe=1')).length);
  writeFileSync(join(SHOTS, `${TAG}-report.json`), JSON.stringify(report, null, 2));
} finally {
  await app.close().catch(() => undefined);
}
