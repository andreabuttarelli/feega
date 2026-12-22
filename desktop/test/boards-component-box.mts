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
const NAMES = (process.env.NAMES ?? 'PitchViewer,NaturalButton').split(',');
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

  return { app, page };
}

const dir = () => join(project, '.feega/boards');
const boardDirs = () => readdirSync(dir()).filter((one) => existsSync(join(dir(), one, 'board.json')));
type Item = { id: string; kind: string; source: string; x: number; y: number; w: number; h: number };
const itemsOf = (board: string) => (JSON.parse(readFileSync(join(dir(), board, 'board.json'), 'utf8')).items as Item[]).filter((one) => one.kind === 'component');
const specOf = (board: string) => JSON.parse(readFileSync(join(dir(), board, itemsOf(board)[0].source), 'utf8'));


type R = { l: number; t: number; w: number; h: number };
const rectOf = async (page: Page, sel: string): Promise<R | null> => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; }).catch(() => null);
const checks: string[] = [];
const errors: string[] = [];
async function same(page: Page, label: string, name: string) {
  await page.waitForTimeout(700);
  const handles = await rectOf(page, '[data-testid=component-handles]');
  const halo = await rectOf(page, '[data-testid=board-frame-halo].on');
  const frame = await rectOf(page, '[data-testid=canvas-frame]');
  const gaps = [halo, frame].map((o) => (handles && o ? Math.max(Math.abs(handles.l - o.l), Math.abs(handles.t - o.t), Math.abs(handles.w - o.w), Math.abs(handles.h - o.h)) : -1));
  const line = `${name} ${label}: handles-vs-halo ${gaps[0].toFixed(1)} handles-vs-frame ${gaps[1].toFixed(1)}`;
  checks.push(line);
  console.log(line);
  await page.screenshot({ path: join(SHOTS, `${TAG}-${name}-${label.replace(/\W+/g, '-')}.png`) });
}
const { app, page } = await launch();
page.on('pageerror', (error) => errors.push(error.message));
try {
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();
  for (const name of NAMES) {
    await page.locator('[data-testid=board-new]').click();
    await page.locator('[data-testid=board-canvas]').waitFor();
    await page.waitForTimeout(800);
    await page.locator('[data-testid=board-add-component]').click();
    await page.locator('[data-testid=board-component-search]').fill(name);
    await page.locator(`[data-testid=board-component-option][data-name=${name}]`).first().click({ timeout: 30000 });
    await page.locator('[data-testid=component-handles]').waitFor({ timeout: 30000 });
    await page.waitForTimeout(10000);
    await same(page, 'landed', name);
    const frame = (await rectOf(page, '[data-testid=canvas-frame] .hit, [data-testid=canvas-open]'))!;
    const from = { x: frame.l + frame.w / 2, y: frame.t + frame.h / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 40, { steps: 5 });
    await same(page, 'mid-drag', name);
    await page.mouse.move(from.x + 200, from.y + 120, { steps: 8 });
    await page.mouse.up();
    await same(page, 'after-drag', name);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await same(page, 'arrows', name);
    await page.keyboard.press('Meta+z');
    await same(page, 'undo', name);
    await page.keyboard.press('Meta+Shift+z');
    await same(page, 'redo', name);
    await page.mouse.click(200 + 900, 800);
    await same(page, 'deselected', name);
    const body = (await rectOf(page, '[data-testid=canvas-frame]'))!;
    await page.mouse.click(body.l + body.w / 2, body.t + body.h / 2);
    await same(page, 'reselected', name);
    const se = (await rectOf(page, '[data-testid=component-handles] [data-grip=se]'))!;
    await page.mouse.move(se.l + se.w / 2, se.t + se.h / 2);
    await page.mouse.down();
    await page.mouse.move(se.l + 80, se.t + 60, { steps: 6 });
    await same(page, 'resize-mid', name);
    await page.mouse.up();
    await same(page, 'after-resize', name);
    await page.keyboard.press('-');
    await same(page, 'zoom-out', name);
    await page.mouse.move(from.x, from.y);
  }
  writeFileSync(join(SHOTS, `${TAG}-checks.txt`), checks.join('\n'));
  console.log('checked', checks.length, 'pageerrors', errors.length);
  const worst = checks.map((one) => Number(one.match(/handles-vs-halo ([-\d.]+)/)![1]));
  if (errors.length > 0 || worst.some((gap) => gap < 0 || gap >= 2)) {
    throw new Error('handles drift or page errors');
  }
} finally {
  await app.close().catch(() => undefined);
}
