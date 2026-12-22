import { cpus, loadavg } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openApp, sleep, type App, type Point, type Wheel } from './canvas-120-app.mts';
import { END, FRAME_BUDGET_MS, MAIN_BUDGET_MS, START, STEP, TRACE_CATEGORIES, eventsOf, stallsOf, summarise, type Stall, type Summary } from './canvas-120-trace.mts';

enum Scene {
  Page = 'page',
  Board = 'board'
}

const env = process.env;
const DESKTOP = resolve(env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url)));
const PROJECT = resolve(env.PROJECT ?? join(DESKTOP, '../landing'));
const SCENES = (env.SCENES ?? Scene.Page).split(',') as Scene[];
const GESTURES = (env.GESTURES ?? 'pan,zoom').split(',');
const SLOWDOWNS = (env.SLOWDOWNS ?? '1,4').split(',').map(Number);
const ROUNDS = Number(env.ROUNDS ?? 1);
const SETTLE_MS = Number(env.SETTLE_MS ?? 20_000);
const STALLS_FOR_MS = Number(env.STALLS_FOR_MS ?? 0);
const OUT = env.OUT ?? '';
const LABEL = env.LABEL ?? 'now';
const STEPS = 360;
const ZOOM_FROM = 0.1;
const ZOOM_TO = 4;
const WHEEL_SPEED = 0.01;
const REST_MS = 2100;
const STALL_MS = 16;
const STALL_WINDOW_MS = 12_000;
const TOP_STALLS = 10;
const BOARD_ITEMS = 10;
const WINDOW = { x: 0, y: 0, width: 2560, height: 1440 };

const CANVAS: Record<Scene, string> = { [Scene.Page]: 'pages-canvas', [Scene.Board]: 'board-canvas' };

const steps = (of: (at: number) => Wheel) => Array.from({ length: STEPS }, (_, i) => of(i / STEPS));

const MOVES: Record<string, Wheel[]> = {
  pan: steps((at) => ({ dx: 6 * Math.sin(at * Math.PI * 4), dy: 26 * Math.sin(at * Math.PI * 2), zoom: false })),
  zoom: steps(() => ({ dx: 0, dy: -Math.log(ZOOM_TO / ZOOM_FROM) / WHEEL_SPEED / STEPS, zoom: true })),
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

  return true;
};

const STOP = (mark: string): number => (performance.mark(mark), (window as any).__moves.size);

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

const OPEN: Record<Scene, (app: App) => Promise<void>> = {
  [Scene.Page]: async (app) => {
    await app.click('[data-testid=design-mode]');
    await app.until('a live page', () => document.querySelector('[data-testid=pages-canvas] iframe.shown') !== null, null);
  },
  [Scene.Board]: async (app) => {
    await app.click('[data-testid=flows-mode]');
    await app.until('the board in the list', () => {
      const row = [...document.querySelectorAll<HTMLElement>('[data-testid=boards-list] *')].findLast((one) => one.textContent?.trim() === 'Bench');
      row?.click();

      return row !== undefined;
    }, null);
    await app.until('the board', () => document.querySelector('[data-testid=board-canvas] .world') !== null, null);
  }
};

const scaleOf = (app: App, testid: string) => app.inEditor((id) => Number(document.querySelector(`[data-testid=${id}]`)!.getAttribute('data-scale')), testid);

const middleOf = (app: App, testid: string): Promise<Point> =>
  app.inEditor((id) => {
    const box = document.querySelector(`[data-testid=${id}]`)!.getBoundingClientRect();

    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  }, testid);

async function zoomTo(app: App, at: Point, testid: string, goal: number) {
  for (let i = 0; i < 20; i++) {
    const left = Math.log(goal / (await scaleOf(app, testid)));
    if (Math.abs(left) < 0.02) {
      return;
    }
    await app.play(at, Array.from({ length: 10 }, () => ({ dx: 0, dy: -left / WHEEL_SPEED / 10, zoom: true })));
    await sleep(60);
  }
}

type Row = Summary & { scene: string; gesture: string; slowdown: number; load: number; steps: number; from: number; to: number };

async function measure(app: App, scene: Scene, gesture: string, slowdown: number): Promise<Row> {
  const testid = CANVAS[scene];
  const at = await middleOf(app, testid);
  gesture === 'zoom' && (await zoomTo(app, at, testid, ZOOM_FROM));
  await sleep(REST_MS);
  await app.slow(slowdown);
  const from = await scaleOf(app, testid);
  let moves = 0;
  const buffer = await app.trace(TRACE_CATEGORIES, async () => {
    await app.inEditor(WATCH, [testid, START, STEP]);
    await app.play(at, MOVES[gesture]);
    moves = await app.inEditor(STOP, END);
  });
  await app.slow(1);
  env.KEEP_TRACE && writeFileSync(join(OUT, `${[LABEL, scene, gesture, slowdown].join('-')}.trace.json`), buffer);

  return { scene, gesture, slowdown, load: loadavg()[0], steps: moves, from, to: await scaleOf(app, testid), ...summarise(eventsOf(buffer), moves) };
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

async function budget(app: App, scene: Scene) {
  console.log(COLUMNS.map(([name, width]) => name.padStart(width)).join(' '));
  await sleep(SETTLE_MS);
  for (let round = 0; round < ROUNDS; round++) {
    for (const slowdown of SLOWDOWNS) {
      for (const gesture of GESTURES) {
        print(await measure(app, scene, gesture, slowdown));
      }
    }
  }
}

async function stalls(app: App, scene: Scene) {
  const testid = CANVAS[scene];
  const opened = Date.now();
  const at = await middleOf(app, testid);
  const found: Stall[] = [];
  const total = { shown: 0, screen: 0, freezes: 0, frozenMs: 0 };
  while (Date.now() - opened < STALLS_FOR_MS) {
    const since = Date.now() - opened;
    const buffer = await app.trace(TRACE_CATEGORIES, async () => {
      await app.inEditor(WATCH, [testid, START, STEP]);
      for (const begun = Date.now(); Date.now() - begun < STALL_WINDOW_MS; ) {
        await app.play(at, MOVES.pan);
        await app.play(at, MOVES.sway);
      }
      await app.inEditor(STOP, END);
    });
    env.KEEP_TRACE && writeFileSync(join(OUT, `${LABEL}-stalls-${Math.round(since / 1000)}.trace.json`), buffer);
    const events = eventsOf(buffer);
    const { frames } = summarise(events, 1);
    const here = stallsOf(events, STALL_MS).map((one) => ({ ...one, at: one.at + since }));
    const editor = here.filter((one) => one.thread === 'editor');
    found.push(...here);
    for (const key of ['shown', 'screen', 'freezes', 'frozenMs'] as const) {
      total[key] += frames[key];
    }
    console.log(`${Math.round(since / 1000)}s: ${frames.shown} of ${frames.screen} frames, ${frames.freezes} freezes over 50 ms (${frames.frozenMs} ms), worst ${frames.worst.join('/')} ms, ${editor.length} editor tasks over ${STALL_MS} ms, longest ${Math.max(0, ...editor.map((one) => one.ms))}`);
  }
  console.log(`\nIn all ${total.shown} of ${total.screen} frames, ${total.freezes} freezes, ${total.frozenMs} ms frozen, load ${Math.round(loadavg()[0])}`);
  for (const thread of new Set(found.map((one) => one.thread))) {
    const mine = found.filter((one) => one.thread === thread).sort((a, b) => b.ms - a.ms);
    console.log(`\n${thread}: ${mine.length} tasks over ${STALL_MS} ms, ${mine.reduce((sum, one) => sum + one.ms, 0)} ms in all`);
    mine.slice(0, TOP_STALLS).forEach((one) => console.log(`  ${(one.at / 1000).toFixed(1).padStart(6)}s ${String(one.ms).padStart(5)} ms (cpu ${one.cpuMs}) ${one.what}`));
  }
}

console.log(`Canvas on ${PROJECT}\n${cpus()[0].model}, load ${Math.round(loadavg()[0])}. CPU in ms per camera step, budget ${FRAME_BUDGET_MS} in total and ${MAIN_BUDGET_MS} on the main thread.`);
for (const scene of SCENES) {
  scene === Scene.Board && seedBoard();
  const app = await openApp({ desktop: DESKTOP, project: PROJECT, port: Number(env.INSPECT_PORT ?? 9748), window: WINDOW, runsDir: env.FEEGA_RUNS_DIR ?? '/tmp/c120r' });
  try {
    await OPEN[scene](app);
    await (STALLS_FOR_MS > 0 ? stalls(app, scene) : budget(app, scene));
    env.SHOT && (await app.picture(`${env.SHOT}-${scene}.png`));
  } finally {
    await app.close();
  }
}
process.exit(0);
