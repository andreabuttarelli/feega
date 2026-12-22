import { cpus, loadavg, tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type CDPSession, type ElectronApplication, type Page } from 'playwright';
import { FRAME_BUDGET_MS, MAIN_BUDGET_MS, TRACE_CATEGORIES, eventsOf, summarise, type Summary } from './canvas-120-trace.mts';

enum Scene {
  Page = 'page',
  Board = 'board'
}

const env = process.env;
const DESKTOP = env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const PROJECT = resolve(env.PROJECT ?? join(DESKTOP, '../landing'));
const SCENES = (env.SCENES ?? Scene.Page).split(',') as Scene[];
const GESTURES = (env.GESTURES ?? 'pan,zoom').split(',');
const SLOWDOWNS = (env.SLOWDOWNS ?? '1,4').split(',').map(Number);
const ROUNDS = Number(env.ROUNDS ?? 1);
const SETTLE_MS = Number(env.SETTLE_MS ?? 20_000);
const PORT = Number(env.CDP_PORT ?? 9747);
const OUT = env.OUT ?? '';
const EVENT_MS = 1000 / 120;
const PAN_MS = 3000;
const ZOOM_FROM = 0.1;
const ZOOM_TO = 4;
const WINDOW = { x: 0, y: 0, width: 2560, height: 1440 };
const STOP_MS = 700;
const BOARD_ITEMS = 10;
const RUNS_DIR = env.FEEGA_RUNS_DIR ?? '/tmp/c120r';
const HOME = env.FEEGA_HOME ?? mkdtempSync(join(tmpdir(), 'c120-home-'));

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Point = { x: number; y: number };
type Wheel = { dx: number; dy: number; zoom: boolean };

async function wheel(cdp: CDPSession, at: Point, { dx, dy, zoom }: Wheel) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: dx, deltaY: dy, modifiers: zoom ? 2 : 0 });
}

async function play(cdp: CDPSession, at: Point, moves: Wheel[]) {
  const start = performance.now();
  const sent: Promise<void>[] = [];
  for (const [i, move] of moves.entries()) {
    const wait = start + i * EVENT_MS - performance.now();
    wait > 0 && (await sleep(wait));
    sent.push(wheel(cdp, at, move));
  }
  await Promise.all(sent);
}

const scaleOf = (page: Page, testid: string) => page.evaluate((id) => Number(document.querySelector(`[data-testid=${id}]`)!.getAttribute('data-scale')), testid);

async function zoomTo(page: Page, cdp: CDPSession, at: Point, testid: string, goal: number) {
  for (let i = 0; i < 60; i++) {
    const now = await scaleOf(page, testid);
    if (Math.abs(Math.log(goal / now)) < 0.02) {
      return;
    }
    await wheel(cdp, at, { dx: 0, dy: Math.max(-40, Math.min(40, -Math.log(goal / now) * 100)), zoom: true });
    await sleep(60);
  }
}

const panMoves = (): Wheel[] => {
  const count = Math.round(PAN_MS / EVENT_MS);

  return Array.from({ length: count }, (_, i) => ({ dx: 6 * Math.sin((i / count) * Math.PI * 4), dy: 26 * Math.sin((i / count) * Math.PI * 2), zoom: false }));
};

const zoomMoves = (speed: number): Wheel[] => {
  const count = Math.round(PAN_MS / EVENT_MS);
  const step = -Math.log(ZOOM_TO / ZOOM_FROM) / speed / count;

  return Array.from({ length: count }, () => ({ dx: 0, dy: step, zoom: true }));
};

const WHEEL_SPEED = 0.01;

const PREPARE: Record<string, (page: Page, cdp: CDPSession, at: Point, testid: string) => Promise<void>> = {
  pan: async () => undefined,
  zoom: (page, cdp, at, testid) => zoomTo(page, cdp, at, testid, ZOOM_FROM)
};

const MOVES: Record<string, () => Wheel[]> = { pan: panMoves, zoom: () => zoomMoves(WHEEL_SPEED) };

const WATCH = (id: string) => {
  const w = window as any;
  const world = document.querySelector(`[data-testid=${id}] .world`)!;
  w.__moves = new Set<string>();
  w.__watch?.disconnect();
  w.__watch = new MutationObserver(() => w.__moves.add((world as HTMLElement).style.transform));
  w.__watch.observe(world, { attributes: true, attributeFilter: ['style'] });
  performance.mark('gesture-start');
};

function seedBoard() {
  const dir = join(PROJECT, '.feega/boards/bench');
  mkdirSync(dir, { recursive: true });
  const items = Array.from({ length: BOARD_ITEMS }, (_, i) => {
    const phone = i % 2 === 1;
    const id = `v${i}`;
    writeFileSync(join(dir, `${id}.json`), JSON.stringify({ route: '/', device: phone ? 'phone' : 'desktop', scroll: { top: i * 700, inner: [] }, steps: [] }));

    return { id, kind: 'view', x: (i % 4) * 1400, y: Math.floor(i / 4) * 950, w: phone ? 390 : 1280, h: phone ? 844 : 800, author: null, source: `${id}.json` };
  });
  writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Bench', items }));
}

async function editorPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 400; i++) {
    const page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    if (page) {
      return page;
    }
    await sleep(500);
  }
  throw new Error('the editor never opened');
}

const OPEN: Record<Scene, (page: Page) => Promise<string>> = {
  [Scene.Page]: async (page) => {
    await page.locator('[data-testid=design-mode]').click();
    await page.locator('[data-testid=pages-canvas] iframe.shown').first().waitFor({ timeout: 120_000 });

    return 'pages-canvas';
  },
  [Scene.Board]: async (page) => {
    await page.locator('[data-testid=flows-mode]').click();
    await page.locator('[data-testid=boards-list] >> text=Bench').first().click();
    await page.locator('[data-testid=board-canvas]').waitFor();

    return 'board-canvas';
  }
};

type Opened = { app: ElectronApplication; page: Page; testid: string; userData: string };

async function open(scene: Scene): Promise<Opened> {
  scene === Scene.Board && seedBoard();
  const userData = mkdtempSync(join(tmpdir(), 'c120-'));
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [PROJECT], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
  mkdirSync(join(HOME, '.config/feega'), { recursive: true });
  writeFileSync(join(HOME, '.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
  const app = await _electron.launch({
    executablePath: createRequire(import.meta.url)('electron') as string,
    args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${PORT}`, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', PROJECT],
    env: { ...env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: RUNS_DIR, FEEGA_HOME: HOME } as Record<string, string>
  });
  await app.firstWindow();
  await app.evaluate(({ BrowserWindow }, bounds) => BrowserWindow.getAllWindows().forEach((one) => one.setBounds(bounds)), WINDOW);
  const page = await editorPage(app);
  page.setDefaultTimeout(120_000);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 8000 }).catch(() => undefined);
  const testid = await OPEN[scene](page);

  return { app, page, testid, userData };
}

type Row = Summary & { scene: string; gesture: string; slowdown: number; load: number; moves: number; from: number; to: number };

async function measure({ page, testid }: Opened, scene: Scene, gesture: string, slowdown: number): Promise<Row> {
  const cdp = await page.context().newCDPSession(page);
  const box = (await page.locator(`[data-testid=${testid}]`).boundingBox())!;
  const at = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  await PREPARE[gesture](page, cdp, at, testid);
  await sleep(STOP_MS * 3);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const from = await scaleOf(page, testid);
  await browser.startTracing(browser.contexts()[0].pages()[0], { categories: TRACE_CATEGORIES, screenshots: false });
  await page.evaluate(WATCH, testid);
  await play(cdp, at, MOVES[gesture]());
  const moves = await page.evaluate(() => (performance.mark('gesture-end'), (window as any).__moves.size as number));
  await sleep(300);
  const buffer = await browser.stopTracing();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await browser.close();
  const name = [env.LABEL ?? 'now', scene, gesture, slowdown].join('-');
  env.KEEP_TRACE && writeFileSync(join(OUT, `${name}.trace.json`), buffer);

  return { scene, gesture, slowdown, load: loadavg()[0], moves, from, to: await scaleOf(page, testid), ...summarise(eventsOf(buffer)) };
}

const cell = (value: number | string, width = 7) => String(value).padStart(width);

function print(row: Row) {
  const { frames, cpu } = row;
  const held = cpu.total <= FRAME_BUDGET_MS && cpu.main <= MAIN_BUDGET_MS && frames.missed === 0;
  console.log([row.scene.padEnd(6), row.gesture.padEnd(5), cell(`${row.slowdown}x`, 3), cell(row.moves), cell(frames.delivered, 9), cell(frames.missed, 6), cell(frames.worst.join('/'), 15), cell(cpu.main), cell(cpu.pages), cell(cpu.compositor), cell(cpu.raster), cell(cpu.gpu), cell(cpu.total), cell(cpu.worstMain, 9), ` ${row.from.toFixed(2)}>${row.to.toFixed(2)}`, cell(row.load.toFixed(0), 5), held ? ' ok' : ' over'].join(' '));
}

console.log(`canvas gestures on ${PROJECT}\n${cpus()[0].model}, load ${loadavg()[0].toFixed(0)}. CPU in ms per camera step. Budget: ${FRAME_BUDGET_MS} in total, ${MAIN_BUDGET_MS} on the main thread, no frame missed.`);
console.log('scene  moves cpu   steps delivered missed  worst gaps ms    main   pages    comp  raster     gpu   total worstMain   zoom       load');

const rows: Row[] = [];
for (const scene of SCENES) {
  const opened = await open(scene);
  try {
    await opened.page.waitForTimeout(SETTLE_MS);
    for (let round = 0; round < ROUNDS; round++) {
      for (const slowdown of SLOWDOWNS) {
        for (const gesture of GESTURES) {
          const row = await measure(opened, scene, gesture, slowdown);
          rows.push(row);
          print(row);
        }
      }
    }
    env.SHOT && (await opened.page.screenshot({ path: `${env.SHOT}-${scene}.png` }));
  } finally {
    await opened.app.close().catch(() => undefined);
    rmSync(opened.userData, { recursive: true, force: true });
  }
}
OUT && writeFileSync(join(OUT, `${env.LABEL ?? 'now'}.json`), JSON.stringify(rows, null, 1));
env.FEEGA_HOME ?? rmSync(HOME, { recursive: true, force: true });
process.exit(0);
