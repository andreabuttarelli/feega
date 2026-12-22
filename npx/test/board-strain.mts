import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type CDPSession, type Page } from 'playwright';
import { routesOf, seedStrain, type Strain } from './board-strain-seed.mts';

const env = process.env;
const CLI = resolve(env.CLI ?? fileURLToPath(new URL('../dist/cli.cjs', import.meta.url)));
const PROJECT = resolve(env.PROJECT ?? '');
const SIZES = (env.SIZES ?? '10,25,50').split(',').map(Number);
const ONLY = env.ONLY?.split(',') ?? null;
const PORT = Number(env.PORT ?? 9761);
const DEBUG_PORT = Number(env.DEBUG_PORT ?? 9762);
const FILL_CAP_MS = Number(env.FILL_CAP_MS ?? 90_000);
const LABEL = env.LABEL ?? 'now';
const OUT = env.OUT ?? '';
const SCREEN = { width: 1600, height: 1000 };
const START_MS = 180_000;
const STOP_MS = 8000;
const STEPS = 180;
const STEP_MS = 1000 / 60;
const REST_MS = 6000;
const QUIET_MS = 1500;
const MANY = 20;
const MARKER = '.strain-copy';
const MAX_LOAD = 20;
const CALM_WAIT_MS = 120_000;
const TYPED = 'the quick brown fox jumps over it ';

if (!existsSync(join(PROJECT, MARKER))) {
  throw new Error(`${PROJECT} is not a copy made for this bench: put an empty ${MARKER} file in it. Its boards are erased.`);
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function calmMachine() {
  const until = Date.now() + CALM_WAIT_MS;
  while (loadavg()[0] > MAX_LOAD && Date.now() < until) {
    await sleep(2000);
  }
  if (loadavg()[0] > MAX_LOAD) {
    console.log(`Stopped: load ${loadavg()[0].toFixed(0)} is over ${MAX_LOAD}, the figures would not hold.`);
    process.exit(2);
  }
}

await calmMachine();
const HOME = mkdtempSync(join(tmpdir(), 'strain-'));

type Editor = { cli: ChildProcess; url: string; app: string };

function start(): Promise<Editor> {
  mkdirSync(join(HOME, '.config/feega'), { recursive: true });
  writeFileSync(join(HOME, '.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
  writeFileSync(join(HOME, 'settings.json'), JSON.stringify({ 'feegaInspect.autoReplayFlows': false }));
  const cli = spawn(process.execPath, [CLI, PROJECT, '--port', String(PORT), '--no-open'], { stdio: ['pipe', 'pipe', 'inherit'], env: { ...env, FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: HOME, FEEGA_SETTINGS_FILE: join(HOME, 'settings.json') } });

  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('the editor did not start')), START_MS);
    let said = '';
    cli.stdout!.on('data', (data) => {
      said += data;
      const app = /app on (https?:\/\/\S+)/.exec(said)?.[1];
      const url = /editor ready on (\S+)/.exec(said)?.[1];
      if (app && url) {
        clearTimeout(timer);
        done({ cli, url, app });
      }
    });
    cli.once('exit', () => fail(new Error(`the editor stopped: ${said}`)));
  });
}

async function stop({ cli }: Editor) {
  const gone = new Promise((done) => cli.once('exit', done));
  cli.stdin!.end();
  await Promise.race([gone, sleep(STOP_MS)]);
  cli.exitCode === null && cli.kill();
}

type Process = { pid: number; parent: number; mb: number; command: string };

function memoryOf(root: number): { renderers: number; total: number } {
  const all: Process[] = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim().split('\n').map((line) => {
    const [pid, parent, rss, ...command] = line.trim().split(/\s+/);

    return { pid: Number(pid), parent: Number(parent), mb: Number(rss) / 1024, command: command.join(' ') };
  });
  const ours = new Set([root]);
  for (let before = 0; before !== ours.size; ) {
    before = ours.size;
    all.forEach((one) => ours.has(one.parent) && ours.add(one.pid));
  }
  const mine = all.filter((one) => ours.has(one.pid));
  const sum = (list: Process[]) => Math.round(list.reduce((total, one) => total + one.mb, 0));

  return { renderers: sum(mine.filter((one) => one.command.includes('--type=renderer'))), total: sum(mine) };
}

const RECORD = () => {
  const w = window as any;
  w.__strain = { long: [], frames: [], live: 0, hidden: 0, on: false };
  new PerformanceObserver((list) => list.getEntries().forEach((entry) => w.__strain.long.push(entry.duration))).observe({ entryTypes: ['longtask'] });
  let last = 0;
  const tick = (now: number) => {
    w.__strain.on && last && w.__strain.frames.push(now - last);
    last = w.__strain.on ? now : 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const COUNT = () => {
  const root = document.querySelector('[data-testid=board-canvas]');
  const screen = root?.getBoundingClientRect();
  const tiles = [...document.querySelectorAll<HTMLElement>('[data-testid=board-canvas] [data-testid=canvas-frame]')];
  const seen = tiles.filter((one) => {
    const box = one.getBoundingClientRect();

    return screen !== undefined && box.right > screen.left && box.left < screen.right && box.bottom > screen.top && box.top < screen.bottom;
  });
  const filled = (one: HTMLElement) => one.querySelector('img.shot, iframe.shown') !== null;
  const frames = [...document.querySelectorAll('iframe')];
  const live = frames.filter((one) => one.closest('[data-testid=canvas-frame]')).length;

  return { silent: root?.querySelectorAll('[data-testid=board-frame-unanswered]').length ?? 0, tiles: tiles.length, seen: seen.length, filledSeen: seen.filter(filled).length, filled: tiles.filter(filled).length, live, hidden: frames.length - live };
};

type Cost = { action: string; steps: number; mainMs: number; styleMs: number; layoutMs: number; scriptMs: number; long: number; longest: number; p95: number; worst: number };

const METRICS = ['TaskDuration', 'RecalcStyleDuration', 'LayoutDuration', 'ScriptDuration'] as const;

async function metricsOf(cdp: CDPSession): Promise<Record<string, number>> {
  const { metrics } = await cdp.send('Performance.getMetrics');

  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
}

async function cost(page: Page, cdp: CDPSession, action: string, steps: number, work: () => Promise<void>): Promise<Cost> {
  await sleep(QUIET_MS);
  await page.evaluate(() => Object.assign((window as any).__strain, { long: [], frames: [], on: true }));
  const before = await metricsOf(cdp);
  await work();
  const after = await metricsOf(cdp);
  const { long, frames } = (await page.evaluate(() => (((window as any).__strain.on = false), (window as any).__strain))) as { long: number[]; frames: number[] };
  const [main, style, layout, script] = METRICS.map((name) => +(((after[name] - before[name]) * 1000) / steps).toFixed(2));
  const sorted = [...frames].sort((a, b) => a - b);

  return { action, steps, mainMs: main, styleMs: style, layoutMs: layout, scriptMs: script, long: long.length, longest: Math.round(Math.max(0, ...long)), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0), worst: Math.round(sorted.at(-1) ?? 0) };
}

async function paced(steps: number, step: (i: number) => Promise<unknown>) {
  const begun = performance.now();
  for (let i = 0; i < steps; i++) {
    const wait = begun + i * STEP_MS - performance.now();
    wait > 0 && (await sleep(wait));
    await step(i);
  }
}

async function fill(page: Page) {
  const begun = Date.now();
  const got = { screenMs: 0, allMs: 0, quietMs: 0, maxLive: 0, maxHidden: 0, filled: 0, silent: 0, tiles: 0 };
  let quietSince = 0;
  while (Date.now() - begun < FILL_CAP_MS) {
    const now = await page.evaluate(COUNT);
    const spent = Date.now() - begun;
    got.maxLive = Math.max(got.maxLive, now.live);
    got.maxHidden = Math.max(got.maxHidden, now.hidden);
    got.filled = now.filled;
    got.tiles = now.tiles;
    got.silent = now.silent;
    now.tiles > 0 && now.filledSeen === now.seen && (got.screenMs ||= spent);
    now.tiles > 0 && now.filled === now.tiles && (got.allMs ||= spent);
    quietSince = now.hidden === 0 && got.screenMs > 0 ? quietSince || spent : 0;
    if (quietSince > 0 && spent - quietSince > 4000) {
      got.quietMs = quietSince;
      break;
    }
    await sleep(250);
  }

  return got;
}

const boxOf = (page: Page, key: string) => page.locator(`[data-testid=board-canvas] [data-testid=canvas-frame][data-key="${key}"]`).boundingBox();

async function drag(page: Page, from: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await paced(STEPS, (i) => page.mouse.move(from.x + 60 * Math.sin((i / STEPS) * Math.PI * 2), from.y + 40 * Math.sin((i / STEPS) * Math.PI * 2)));
  await page.mouse.up();
}

type Result = { board: string; pages: number; items: number; fill: Awaited<ReturnType<typeof fill>>; memory: ReturnType<typeof memoryOf>; live: number; costs: Cost[]; errors: string[]; load: number };

async function strain(editor: Editor, board: Strain): Promise<Result> {
  const server = await chromium.launchServer({ headless: true, args: [`--remote-debugging-port=${DEBUG_PORT}`] });
  const browser = await chromium.connect(server.wsEndpoint());
  try {
    const page = await browser.newPage({ viewport: SCREEN, deviceScaleFactor: 1 });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error).slice(0, 160)));
    page.setDefaultTimeout(60_000);
    await page.addInitScript(RECORD);
    await page.goto(editor.url);
    await page.locator('[data-testid=design-mode]').waitFor();
    await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 4000 }).catch(() => undefined);
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-testid=flows-mode]')!.click());
    await page.locator('[data-testid=boards-list]').waitFor();
    await page.locator('[data-testid=boards-list]').getByText(board.title, { exact: true }).first().click();
    await page.locator('[data-testid=board-canvas]').waitFor();
    const filled = await fill(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const memory = memoryOf(server.process().pid!);
    const { live } = await page.evaluate(COUNT);
    env.SHOT && (await page.screenshot({ path: `${env.SHOT}-${LABEL}-${board.id}.png` }));

    const costs: Cost[] = [];
    const run = async (action: string, steps: number, work: () => Promise<void>) => costs.push(await cost(page, cdp, action, steps, work));
    const canvas = (await page.locator('[data-testid=board-canvas]').boundingBox())!;
    const middle = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height / 2 };

    await run('rest', REST_MS / STEP_MS, () => sleep(REST_MS).then(() => undefined));
    await page.mouse.move(middle.x, middle.y);
    await run('pan', STEPS, () => paced(STEPS, (i) => page.mouse.wheel(12 * Math.sin((i / STEPS) * Math.PI * 2), 24 * Math.sin((i / STEPS) * Math.PI * 2))));
    await page.keyboard.down('Control');
    await run('zoom', STEPS, () => paced(STEPS, (i) => page.mouse.wheel(0, -3 * Math.sin((i / STEPS) * Math.PI * 2))));
    await page.keyboard.up('Control');

    const keys = await page.evaluate((many) => [...document.querySelectorAll<HTMLElement>('[data-testid=board-canvas] [data-testid=canvas-frame]')].filter((one) => {
      const box = one.getBoundingClientRect();
      const at = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);

      return at !== null && one.contains(at);
    }).slice(0, many).map((one) => one.dataset.key!), MANY);
    const centre = async (key: string) => {
      const box = (await boxOf(page, key))!;

      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const first = await centre(keys[0]);
    await run('drag 1', STEPS, () => drag(page, first));
    await page.keyboard.press('Escape');
    for (const [i, key] of keys.entries()) {
      const at = await centre(key);
      i > 0 && (await page.keyboard.down('Shift'));
      await page.mouse.click(at.x, at.y);
      i > 0 && (await page.keyboard.up('Shift'));
    }
    await run(`drag ${keys.length}`, STEPS, async () => drag(page, await centre(keys[0])));
    await page.keyboard.press('Escape');

    const note = page.locator('[data-testid=board-item]').first();
    await note.dblclick({ timeout: 5000 }).catch(() => errors.push('the note could not be opened'));
    if ((await page.locator('[data-testid=board-text-edit]').count()) > 0) {
      await run('type', TYPED.length * 3, () => paced(TYPED.length * 3, (i) => page.keyboard.press(TYPED[i % TYPED.length] === ' ' ? 'Space' : TYPED[i % TYPED.length])));
    }

    return { board: board.id, pages: board.pages, items: board.items, fill: filled, memory, live, costs, errors: [...new Set(errors)], load: Math.round(loadavg()[0]) };
  } finally {
    await browser.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}

const sec = (ms: number) => (ms ? `${(ms / 1000).toFixed(1)}s` : `>${FILL_CAP_MS / 1000}s`);

function print({ board, pages, items, fill, memory, live, costs, errors, load }: Result) {
  console.log(`\n${board}: ${pages} pages, ${items} items, load ${load}`);
  console.log(`  filled on screen ${sec(fill.screenMs)}, all ${sec(fill.allMs)} (${fill.filled} of ${fill.tiles}, ${fill.silent} say they didn't load), background quiet ${sec(fill.quietMs)}. Most live at once ${fill.maxLive}, hidden ${fill.maxHidden}. Now live ${live}. Memory ${memory.renderers} MB renderers, ${memory.total} MB browser`);
  console.log(`  ${'action'.padEnd(9)}${['main', 'style', 'layout', 'script', 'long', 'longest', 'p95 gap', 'worst'].map((name) => name.padStart(9)).join('')}`);
  for (const one of costs) {
    console.log(`  ${one.action.padEnd(9)}${[one.mainMs, one.styleMs, one.layoutMs, one.scriptMs, one.long, one.longest, one.p95, one.worst].map((value) => String(value).padStart(9)).join('')}`);
  }
  errors.forEach((error) => console.log(`  ERROR ${error}`));
}

const editor = await start();
try {
  const routes = await routesOf(editor.app);
  const boards = seedStrain(PROJECT, routes, SIZES).filter((one) => ONLY === null || ONLY.includes(one.id.replace('strain-', '')));
  console.log(`[${LABEL}] HEADLESS Chromium on npx feega, ${basename(PROJECT)}, ${routes.length} real pages, ${cpus()[0].model}. Main-thread CPU in ms per step. GPU cost is not measured, frame gaps include software drawing.`);
  const results: Result[] = [];
  for (const board of boards) {
    results.push(await strain(editor, board));
    print(results.at(-1)!);
  }
  OUT && writeFileSync(join(OUT, `strain-${LABEL}.json`), JSON.stringify(results, null, 1));
} finally {
  await stop(editor);
  rmSync(HOME, { recursive: true, force: true });
}
process.exit(0);
