import { cpus, loadavg, tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type CDPSession, type ElectronApplication, type Page } from 'playwright';
import { END, FRAME_BUDGET_MS, MAIN_BUDGET_MS, START, STEP, TRACE_CATEGORIES, eventsOf, stallsOf, summarise, type Stall, type Summary } from './canvas-120-trace.mts';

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
const STALLS_FOR_MS = Number(env.STALLS_FOR_MS ?? 0);
const PORT = Number(env.CDP_PORT ?? 9747);
const OUT = env.OUT ?? '';
const LABEL = env.LABEL ?? 'now';
const EVENT_MS = 1000 / 120;
const GESTURE_MS = 3000;
const ZOOM_FROM = 0.1;
const ZOOM_TO = 4;
const WHEEL_SPEED = 0.01;
const WINDOW = { x: 0, y: 0, width: 2560, height: 1440 };
const REST_MS = 2100;
const STALL_MS = 16;
const STALL_WINDOW_MS = 15_000;
const TOP_STALLS = 10;
const BOARD_ITEMS = 10;
const HOME = mkdtempSync(join(tmpdir(), 'c120-home-'));
const RUNS_DIR = env.FEEGA_RUNS_DIR ?? '/tmp/c120r';

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Point = { x: number; y: number };
type Wheel = { dx: number; dy: number; zoom: boolean };
type Opened = { app: ElectronApplication; page: Page; testid: string; userData: string; launchedAt: number };

const wheel = (cdp: CDPSession, at: Point, { dx, dy, zoom }: Wheel) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: dx, deltaY: dy, modifiers: zoom ? 2 : 0 });

async function play(cdp: CDPSession, at: Point, moves: Wheel[]) {
  const start = performance.now();
  const sent: Promise<unknown>[] = [];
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
    await wheel(cdp, at, { dx: 0, dy: Math.max(-40, Math.min(40, -Math.log(goal / now) / WHEEL_SPEED)), zoom: true });
    await sleep(60);
  }
}

const COUNT = Math.round(GESTURE_MS / EVENT_MS);
const steps = (of: (at: number) => Wheel) => Array.from({ length: COUNT }, (_, i) => of(i / COUNT));

const MOVES: Record<string, Wheel[]> = {
  pan: steps((at) => ({ dx: 6 * Math.sin(at * Math.PI * 4), dy: 26 * Math.sin(at * Math.PI * 2), zoom: false })),
  zoom: steps(() => ({ dx: 0, dy: -Math.log(ZOOM_TO / ZOOM_FROM) / WHEEL_SPEED / COUNT, zoom: true })),
  sway: steps((at) => ({ dx: 0, dy: -1.4 * Math.sin(at * Math.PI * 2), zoom: true }))
};

const WATCH = ([id, mark, step]: string[]) => {
  const w = window as any;
  const world = document.querySelector<HTMLElement>(`[data-testid=${id}] .world`)!;
  w.__moves = new Set<string>();
  w.__watch?.disconnect();
  w.__watch = new MutationObserver(() => (w.__moves.add(world.style.transform), performance.mark(step)));
  w.__watch.observe(world, { attributes: true, attributeFilter: ['style'] });
  performance.mark(mark);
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
    await sleep(250);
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

function settle(userData: string) {
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [PROJECT], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
  mkdirSync(join(HOME, '.config/feega'), { recursive: true });
  writeFileSync(join(HOME, '.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
}

async function open(scene: Scene): Promise<Opened> {
  scene === Scene.Board && seedBoard();
  const userData = mkdtempSync(join(tmpdir(), 'c120-'));
  settle(userData);
  const app = await _electron.launch({
    executablePath: createRequire(import.meta.url)('electron') as string,
    args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=${PORT}`, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', PROJECT],
    env: { ...env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: RUNS_DIR, FEEGA_HOME: HOME } as Record<string, string>
  });
  await app.firstWindow();
  await app.evaluate(({ BrowserWindow }, bounds) => BrowserWindow.getAllWindows().forEach((one) => one.setBounds(bounds)), WINDOW);
  const page = await editorPage(app);
  page.setDefaultTimeout(120_000);

  return { app, page, testid: await OPEN[scene](page), userData, launchedAt: Date.now() };
}

async function traced(page: Page, work: () => Promise<void>) {
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  await browser.startTracing(browser.contexts()[0].pages()[0], { categories: TRACE_CATEGORIES, screenshots: false });
  await work();
  await sleep(100);
  const buffer = await browser.stopTracing();
  await browser.close();

  return buffer;
}

async function middleOf(page: Page, testid: string): Promise<Point> {
  const box = (await page.locator(`[data-testid=${testid}]`).boundingBox())!;

  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

type Row = Summary & { scene: string; gesture: string; slowdown: number; load: number; steps: number; from: number; to: number };

async function measure({ page, testid }: Opened, scene: Scene, gesture: string, slowdown: number): Promise<Row> {
  const cdp = await page.context().newCDPSession(page);
  const at = await middleOf(page, testid);
  gesture === 'zoom' && (await zoomTo(page, cdp, at, testid, ZOOM_FROM));
  await sleep(REST_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const from = await scaleOf(page, testid);
  let moves = 0;
  const buffer = await traced(page, async () => {
    await page.evaluate(WATCH, [testid, START, STEP]);
    await play(cdp, at, MOVES[gesture]);
    moves = await page.evaluate((mark) => (performance.mark(mark), (window as any).__moves.size as number), END);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  env.KEEP_TRACE && writeFileSync(join(OUT, `${[LABEL, scene, gesture, slowdown].join('-')}.trace.json`), buffer);

  return { scene, gesture, slowdown, load: loadavg()[0], steps: moves, from, to: await scaleOf(page, testid), ...summarise(eventsOf(buffer), moves) };
}

const missedOf = ({ frames }: Row) => Math.max(0, frames.screen - frames.shown);
const holds = (row: Row) => row.cpu.total <= FRAME_BUDGET_MS && row.cpu.main <= MAIN_BUDGET_MS && missedOf(row) === 0;

const COLUMNS: [string, number, (row: Row) => string | number][] = [
  ['scene', 5, (r) => r.scene],
  ['move', 5, (r) => r.gesture],
  ['cpu', 4, (r) => `${r.slowdown}x`],
  ['ms', 6, (r) => r.ms],
  ['steps', 6, (r) => r.steps],
  ['screen', 7, (r) => r.frames.screen],
  ['shown', 6, (r) => r.frames.shown],
  ['missed', 7, missedOf],
  ['worst gaps', 14, (r) => r.frames.worst.join('/')],
  ['main', 7, (r) => r.cpu.main],
  ['pages', 7, (r) => r.cpu.pages],
  ['comp', 7, (r) => r.cpu.compositor],
  ['raster', 7, (r) => r.cpu.raster],
  ['gpu', 7, (r) => r.cpu.gpu],
  ['total', 7, (r) => r.cpu.total],
  ['longest', 8, (r) => r.cpu.longest],
  ['zoom', 11, (r) => `${r.from.toFixed(2)}>${r.to.toFixed(2)}`],
  ['load', 5, (r) => Math.round(r.load)]
];

const print = (row: Row) => console.log(COLUMNS.map(([, width, read]) => String(read(row)).padStart(width)).join(' '), holds(row) ? ' ok' : ' over');

async function budget(opened: Opened, scene: Scene) {
  console.log(COLUMNS.map(([name, width]) => name.padStart(width)).join(' '));
  await opened.page.waitForTimeout(SETTLE_MS);
  for (let round = 0; round < ROUNDS; round++) {
    for (const slowdown of SLOWDOWNS) {
      for (const gesture of GESTURES) {
        print(await measure(opened, scene, gesture, slowdown));
      }
    }
  }
}

async function stalls({ page, testid, launchedAt }: Opened) {
  const cdp = await page.context().newCDPSession(page);
  const at = await middleOf(page, testid);
  const found: Stall[] = [];
  let shown = 0;
  let screen = 0;
  while (Date.now() - launchedAt < STALLS_FOR_MS) {
    let since = 0;
    const buffer = await traced(page, async () => {
      since = Date.now() - launchedAt;
      await page.evaluate(WATCH, [testid, START, STEP]);
      for (let spent = Date.now(); Date.now() - spent < STALL_WINDOW_MS; ) {
        await play(cdp, at, MOVES.pan);
        await play(cdp, at, MOVES.sway);
      }
      await page.evaluate((mark) => void performance.mark(mark), END);
    });
    const events = eventsOf(buffer);
    env.KEEP_TRACE && writeFileSync(join(OUT, `${LABEL}-stalls-${Math.round(since / 1000)}.trace.json`), buffer);
    const { frames } = summarise(events, 1);
    const here = stallsOf(events, STALL_MS).map((one) => ({ ...one, at: one.at + since }));
    shown += frames.shown;
    screen += frames.screen;
    found.push(...here);
    console.log(`${Math.round(since / 1000)}s: ${frames.shown} of ${frames.screen} frames, ${frames.freezes} freezes over 50 ms (${frames.frozenMs} ms), worst ${frames.worst.join('/')} ms, ${here.filter((one) => one.thread === 'editor').length} editor tasks over ${STALL_MS} ms, longest ${Math.max(0, ...here.filter((one) => one.thread === 'editor').map((one) => one.ms))}`);
  }
  console.log(`\n${shown} of ${screen} frames shown.`);
  for (const thread of new Set(found.map((one) => one.thread))) {
    const mine = found.filter((one) => one.thread === thread).sort((a, b) => b.ms - a.ms);
    console.log(`\n${thread}: ${mine.length} tasks over ${STALL_MS} ms, ${mine.reduce((sum, one) => sum + one.ms, 0)} ms in all`);
    mine.slice(0, TOP_STALLS).forEach((one) => console.log(`  ${(one.at / 1000).toFixed(1).padStart(6)}s ${String(one.ms).padStart(5)} ms (cpu ${one.cpuMs}) ${one.what}`));
  }
}

console.log(`Canvas on ${PROJECT}\n${cpus()[0].model}, load ${Math.round(loadavg()[0])}. CPU in ms per camera step, budget ${FRAME_BUDGET_MS} in total and ${MAIN_BUDGET_MS} on the main thread.`);
for (const scene of SCENES) {
  const opened = await open(scene);
  try {
    await (STALLS_FOR_MS > 0 ? stalls(opened) : budget(opened, scene));
    env.SHOT && (await opened.page.screenshot({ path: `${env.SHOT}-${scene}.png` }));
  } finally {
    await opened.app.close().catch(() => undefined);
    rmSync(opened.userData, { recursive: true, force: true });
  }
}
rmSync(HOME, { recursive: true, force: true });
process.exit(0);
