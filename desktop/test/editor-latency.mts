import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type CDPSession, type ElectronApplication, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const OUT = process.env.OUT ?? join(tmpdir(), 'editor-latency.json');
const REPS = Number(process.env.REPS ?? 20);
const ONLY = process.env.ONLY?.split(',');
const IDLE_MS = Number(process.env.IDLE_MS ?? 10_000);
const LOAD_MAX = Number(process.env.LOAD_MAX ?? 1e9);
const WORK = mkdtempSync(join(tmpdir(), 'el-'));
const SETTLE_QUIET_MS = 120;
const EVENT_FLOOR_MS = 8;

const PAGE = { heading: [555, 434], button: [557, 508], nav: [730, 301] };

const INSTALL = `(() => {
  const w = window;
  if (w.__el) { return; }
  w.__el = { long: [], events: [], t0: 0, last: 0, mutations: 0 };
  new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__el.long.push({ start: e.startTime, dur: e.duration }))).observe({ entryTypes: ['longtask'] });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__el.events.push({ name: e.name, start: e.startTime, dur: e.duration, proc: e.processingStart - e.startTime }))).observe({ type: 'event', durationThreshold: 16, buffered: false });
  new MutationObserver(() => { w.__el.last = performance.now(); w.__el.mutations++; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  ['pointerdown', 'keydown', 'pointermove', 'click', 'input'].forEach((type) => addEventListener(type, (e) => { if (!w.__el.t0) { w.__el.t0 = e.timeStamp; } }, { capture: true, passive: true }));
})()`;

const ARM = `(() => { const s = window.__el; s.long.length = 0; s.events.length = 0; s.t0 = 0; s.last = 0; s.mutations = 0; s.nodes = document.getElementsByTagName('*').length; s.armed = performance.now(); })()`;
const READ = `(async () => {
  const s = window.__el;
  const quiet = ${SETTLE_QUIET_MS};
  await new Promise((resolve) => { const tick = () => (performance.now() - Math.max(s.last, s.armed) > quiet ? resolve(0) : setTimeout(tick, 20)); tick(); });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = s.t0 || s.armed;
  const evMax = s.events.reduce((m, e) => Math.max(m, e.dur), 0);
  return { settle: s.last ? s.last - t0 : 0, evMax, longMax: s.long.reduce((m, e) => Math.max(m, e.dur), 0), longs: s.long.length, nodes: document.getElementsByTagName('*').length - s.nodes, mutations: s.mutations };
})()`;

type Sample = { settle: number; evMax: number; longMax: number; longs: number; nodes: number; mutations: number };
type Metrics = Record<string, number>;
const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
const load = () => execSync('uptime').toString().replace(/^.*load averages?: /, '').trim().split(' ')[0];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function metrics(cdp: CDPSession): Promise<Metrics> {
  const { metrics: list } = (await cdp.send('Performance.getMetrics')) as { metrics: { name: string; value: number }[] };
  return Object.fromEntries(list.map((one) => [one.name, one.value]));
}

type Gesture = { name: string; setup?: (page: Page) => Promise<void>; act: (page: Page, i: number) => Promise<void> };

const click = (page: Page, [x, y]: number[]) => page.mouse.click(x, y);
const modeButton = (id: string) => (page: Page) => page.locator(`[data-testid=${id}]`).click();

const GESTURES: Gesture[] = [
  { name: 'hover page element', act: async (page, i) => void (await page.mouse.move(...(i % 2 ? PAGE.heading : PAGE.nav) as [number, number], { steps: 4 })) },
  { name: 'select on page', act: async (page, i) => click(page, [PAGE.heading, PAGE.button, PAGE.nav][i % 3]) },
  { name: 'select in layers tree', act: async (page, i) => void (await page.locator('[data-testid=layers-section] [role=treeitem]').nth(1 + (i % 3)).click()) },
  { name: 'toggle layers expand', act: async (page) => void (await page.locator('[data-testid=layers-section] [role=treeitem]').first().dblclick()) },
  { name: 'open feega menu', act: async (page) => { await page.locator('[data-testid=feega-menu]').click(); await sleep(200); await page.keyboard.press('Escape'); } },
  { name: 'open device menu', act: async (page) => { await page.locator('[data-testid=device-button]').click(); await sleep(200); await page.keyboard.press('Escape'); } },
  { name: 'switch to Boards', act: async (page, i) => modeButton(i % 2 ? 'design-mode' : 'flows-mode')(page) },
  { name: 'switch to Data', act: async (page, i) => modeButton(i % 2 ? 'design-mode' : 'data-mode')(page) },
  { name: 'switch to Design system', act: async (page, i) => modeButton(i % 2 ? 'design-mode' : 'design-system-mode')(page) },
  { name: 'open Ask chat', act: async (page) => { await page.locator('[data-testid=ask-agent-bar] >> text=Ask').first().click(); await sleep(300); await page.keyboard.press('Escape'); } },
  { name: 'type in chat', setup: async (page) => void (await page.locator('[data-testid=ask-agent-bar] >> text=Ask').first().click()), act: async (page) => void (await page.keyboard.type('abcdefghij', { delay: 30 })) }
];

async function launch(): Promise<{ app: ElectronApplication; page: Page; started: number }> {
  const userData = join(WORK, 'user');
  mkdirSync(userData, { recursive: true });
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
  mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
  writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
  const started = Date.now();
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') } });
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await sleep(250));
  }
  return { app, page: page!, started };
}

type Row = { pid: number; ppid: number; rssMb: number; cpuS: number; kind: string };
const seconds = (text: string) => text.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
const kindOf = (command: string) => (/--type=gpu/.test(command) ? 'gpu' : /--type=renderer/.test(command) ? 'renderer' : /--type=utility/.test(command) ? 'utility' : /vite|node/.test(command) ? 'node' : 'main');
function tree(root: number): Row[] {
  const all = execSync('ps -axo pid=,ppid=,rss=,time=,command=').toString().trim().split('\n').map((line) => {
    const [pid, ppid, rss, time, ...command] = line.trim().split(/\s+/);
    return { pid: +pid, ppid: +ppid, rssMb: +rss / 1024, cpuS: seconds(time), kind: kindOf(command.join(' ')) };
  });
  const keep = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const row of all) {
      if (!keep.has(row.pid) && keep.has(row.ppid)) {
        keep.add(row.pid);
        grew = true;
      }
    }
  }
  return all.filter((row) => keep.has(row.pid));
}
const byKind = (rows: Row[], key: 'rssMb' | 'cpuS') => Object.fromEntries(Object.entries(Object.groupBy(rows, (row) => row.kind)).map(([kind, group]) => [kind, +group!.reduce((acc, row) => acc + row[key], 0).toFixed(1)]));

const PROFILE = process.env.PROFILE === '1';
const TOP_N = 12;
type Profile = { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[]; samples: number[]; timeDeltas: number[] };
function topSelf(profile: Profile) {
  const names = new Map(profile.nodes.map((n) => [n.id, `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`]));
  const self = new Map<string, number>();
  profile.samples.forEach((id, i) => self.set(names.get(id)!, (self.get(names.get(id)!) ?? 0) + profile.timeDeltas[i] / 1000));
  return [...self].sort((a, b) => b[1] - a[1]).slice(0, TOP_N).map(([n, ms]) => `${Math.round(ms)}ms ${n}`);
}

const { app, page, started } = await launch();
const pid = app.process().pid!;
const result: Record<string, unknown> = { load0: load(), viewport: page.viewportSize() };
try {
  await page.locator('[data-testid=design-mode]').click();
  await page.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 1500 }).catch(() => undefined);
  result.startToLayersMs = Date.now() - started;
  await page.evaluate(INSTALL);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  PROFILE && (await cdp.send('Profiler.enable'));
  await sleep(5000);

  const rows: Record<string, unknown>[] = [];
  for (const gesture of GESTURES) {
    if (ONLY && !ONLY.includes(gesture.name)) {
      continue;
    }
    while (Number(load()) > LOAD_MAX) {
      await sleep(5000);
    }
    await modeButton('design-mode')(page).catch(() => undefined);
    await sleep(800);
    await gesture.setup?.(page).catch(() => undefined);
    const samples: Sample[] = [];
    const before = await metrics(cdp);
    PROFILE && (await cdp.send('Profiler.start'));
    const loadBefore = load();
    try {
      for (let i = 0; i < REPS; i++) {
        await page.evaluate(ARM);
        await gesture.act(page, i);
        samples.push((await page.evaluate(READ)) as Sample);
      }
    } catch (error) {
      console.log('gesture failed', gesture.name, String(error).slice(0, 160));
    }
    PROFILE && console.log(gesture.name, 'TOP SELF TIME', JSON.stringify(topSelf(((await cdp.send('Profiler.stop')) as { profile: Profile }).profile)));
    const after = await metrics(cdp);
    const d = (key: string) => +(((after[key] ?? 0) - (before[key] ?? 0)) * 1000).toFixed(0);
    const col = (key: keyof Sample) => samples.map((s) => s[key]);
    rows.push({
      gesture: gesture.name, n: samples.length, load: `${loadBefore}->${load()}`,
      settleP50: Math.round(q(col('settle'), 0.5)), settleP95: Math.round(q(col('settle'), 0.95)),
      eventP50: Math.round(q(col('evMax'), 0.5)) || EVENT_FLOOR_MS, eventP95: Math.round(q(col('evMax'), 0.95)) || EVENT_FLOOR_MS,
      longTaskMax: Math.round(Math.max(0, ...col('longMax'))), longTasks: col('longs').reduce((a, b) => a + b, 0),
      nodesP50: q(col('nodes'), 0.5), mutationsP50: q(col('mutations'), 0.5),
      scriptMs: d('ScriptDuration'), layoutMs: d('LayoutDuration'), styleMs: d('RecalcStyleDuration'), taskMs: d('TaskDuration')
    });
    console.log(JSON.stringify(rows.at(-1)));
    await page.keyboard.press('Escape');
  }
  result.gestures = rows;

  await modeButton('design-mode')(page);
  const hide = async () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.hide()));
  const show = async () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.show()));
  const returns: number[] = [];
  for (let i = 0; i < 5; i++) {
    await hide();
    await sleep(1500);
    const t = Date.now();
    await show();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    returns.push(Date.now() - t);
  }
  result.returnToWindowMs = returns;

  const c0 = tree(pid);
  await sleep(IDLE_MS);
  const c1 = tree(pid);
  const cpu0 = byKind(c0, 'cpuS');
  const idle = Object.fromEntries(Object.entries(byKind(c1, 'cpuS')).map(([k, v]) => [k, +(((v - (cpu0[k] ?? 0)) / (IDLE_MS / 1000)) * 100).toFixed(1)]));
  result.idleCpuPctOfCore = idle;
  result.memoryMbByKind = byKind(c1, 'rssMb');
  result.domNodes = await page.evaluate(() => document.getElementsByTagName('*').length);
  result.load1 = load();
} finally {
  writeFileSync(OUT, JSON.stringify(result, null, 2));
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
console.log(JSON.stringify(result, null, 2));
process.exit(0);
