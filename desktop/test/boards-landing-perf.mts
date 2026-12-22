import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const COUNTS = (process.env.COUNTS ?? '1,5,10').split(',').map(Number);
const RUNS = Number(process.env.RUNS ?? 3);
const SETTLE_MS = 30_000;
const IDLE_MS = 10_000;
const PAN_STEPS = 160;
const PAN_EVERY_MS = 25;
const DROPPED_GAP_MS = 25;
const OUT = process.env.OUT ?? join(tmpdir(), 'landing-perf.json');

const view = (route: string, device: string, scroll: number, steps: object[]) => JSON.stringify({ route, device, scroll: { top: scroll, inner: [] }, steps });
const click = (name: string) => ({ kind: 'click', label: `Click '${name}'`, src: null, name });
const KINDS = [
  { w: 1280, h: 800, content: view('/', 'desktop', 0, []) },
  { w: 390, h: 844, content: view('/', 'phone', 7620, []) },
  { w: 390, h: 844, content: view('/', 'phone', 0, [click('Menu')]) }
];

function seed(count: number) {
  const boardDir = join(project, '.feega/boards/states');
  rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
  mkdirSync(boardDir, { recursive: true });
  let x = 0;
  const items = Array.from({ length: count }, (_, i) => {
    const kind = KINDS[i % KINDS.length];
    const id = `v${i}`;
    writeFileSync(join(boardDir, `${id}.json`), kind.content);
    const item = { id, kind: 'view', x, y: 0, w: kind.w, h: kind.h, author: null, source: `${id}.json` };
    x += kind.w + 80;
    return item;
  });
  writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Landing', items }));
}

const RECORDER = `(() => { const w = window; w.__rec = { raf: [], long: [], on: true }; const tick = (t) => { w.__rec.raf.push(t); w.__rec.on && requestAnimationFrame(tick); }; requestAnimationFrame(tick); new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__rec.long.push(e.duration))).observe({ entryTypes: ['longtask'] }); })()`;
const READ = `(() => { window.__rec.on = false; const g = window.__rec.raf.slice(1).map((t, i) => t - window.__rec.raf[i]); return { gaps: g, long: window.__rec.long }; })()`;

type Row = { pid: number; ppid: number; rssMb: number; cpuS: number; kind: string };
const seconds = (text: string) => text.split(':').reduce((acc, part) => acc * 60 + Number(part), 0);
const kindOf = (command: string) => (/--type=gpu/.test(command) ? 'gpu' : /--type=renderer/.test(command) ? 'renderer' : /--type=utility/.test(command) ? 'utility' : /launch\.mjs|vite|node/.test(command) ? 'node' : 'main');
const byKind = (rows: Row[], key: 'rssMb' | 'cpuS') => Object.fromEntries(Object.entries(Object.groupBy(rows, (row) => row.kind)).map(([kind, group]) => [kind, Math.round(sum(group!, key))]));

function tree(root: number): Row[] {
  const all = execSync('ps -axo pid=,ppid=,rss=,time=,command=').toString().trim().split('\n').map((line) => {
    const [pid, ppid, rss, time, ...command] = line.trim().split(/\s+/);
    return { pid: +pid, ppid: +ppid, rssMb: +rss / 1024, cpuS: seconds(time), kind: kindOf(command.join(' ')) };
  });
  const keep = new Set([root]);
  let grew = true;
  while (grew) {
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
const sum = (rows: Row[], key: 'rssMb' | 'cpuS') => rows.reduce((acc, row) => acc + row[key], 0);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;

async function once(count: number) {
  seed(count);
  const userData = mkdtempSync(join(tmpdir(), 'bp-'));
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
  const pid = app.process().pid!;
  try {
    await app.firstWindow();
    let page: Page | undefined;
    for (let i = 0; i < 120 && !page; i++) {
      page = app.context().pages().find((one) => isEditorUrl(one.url()));
      page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
    }
    await page!.waitForTimeout(6000);
    await page!.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
    await page!.locator('[data-testid=flows-mode]').click();
    await page!.locator('[data-testid=boards-list]').waitFor();
    await page!.locator('[data-testid=boards-list] >> text=Landing').first().click();
    await page!.locator('[data-testid=board-canvas]').waitFor();
    await page!.locator('[data-testid=board-fit]').click();
    await page!.waitForTimeout(SETTLE_MS);

    const tiles = await page!.locator('[data-testid=board-canvas] [data-testid=canvas-frame]').count();
    const live = await page!.locator('[data-testid=board-canvas] [data-testid=canvas-frame][data-live=true]').count();
    const shown = await page!.locator('[data-testid=board-canvas] iframe.shown').count();
    const memory = Math.round(sum(tree(pid), 'rssMb'));
    const memoryBy = byKind(tree(pid), 'rssMb');

    const c0 = sum(tree(pid), 'cpuS');
    const c0By = byKind(tree(pid), 'cpuS');
    await page!.waitForTimeout(IDLE_MS);
    const idleBy = Object.fromEntries(Object.entries(byKind(tree(pid), 'cpuS')).map(([k, v]) => [k, v - (c0By[k] ?? 0)]));
    const idleCpuPct = +(((sum(tree(pid), 'cpuS') - c0) / (IDLE_MS / 1000)) * 100).toFixed(1);

    const kids = page!.frames().filter((frame) => frame !== page!.mainFrame());
    await page!.evaluate(RECORDER);
    await Promise.all(kids.map((frame) => frame.evaluate(RECORDER).catch(() => undefined)));
    const box = (await page!.locator('[data-testid=board-canvas]').boundingBox())!;
    await page!.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < PAN_STEPS; i++) {
      await page!.mouse.wheel(Math.floor(i / 40) % 2 ? -80 : 80, 0);
      await page!.waitForTimeout(PAN_EVERY_MS);
    }
    const top = (await page!.evaluate(READ)) as { gaps: number[]; long: number[] };
    const inner = (await Promise.all(kids.map((frame) => frame.evaluate(READ).catch(() => null)))).filter(Boolean) as { gaps: number[]; long: number[] }[];
    const fps = +(1000 / (quantile(top.gaps, 0.5) || 1)).toFixed(1);
    const fpsP95 = +(1000 / (quantile(top.gaps, 0.95) || 1)).toFixed(1);
    const dropped = top.gaps.filter((gap) => gap > DROPPED_GAP_MS).length;
    const longTasks = top.long.length + inner.reduce((acc, one) => acc + one.long.length, 0);

    return { count, tiles, live, shown, snapshots: tiles - shown, memoryBy, idleBy, memory, idleCpuPct, fps, fpsP95, dropped, longTasks, load: execSync('uptime').toString().replace(/^.*load averages?: /, '').trim() };
  } finally {
    await app.close().catch(() => undefined);
    rmSync(userData, { recursive: true, force: true });
  }
}

const table: Record<string, unknown>[] = [];
const all: Record<string, unknown>[] = [];
for (const count of COUNTS) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const row = await once(count);
    console.log(JSON.stringify(row));
    runs.push(row);
    all.push(row);
  }
  const med = (key: keyof (typeof runs)[number]) => median(runs.map((r) => r[key] as number));
  table.push({ views: count, live: med('live'), shown: med('shown'), snapshots: med('snapshots'), memoryMb: med('memory'), idleCpuPct: med('idleCpuPct'), fps: med('fps'), fpsP95: med('fpsP95'), dropped: med('dropped'), longTasks: med('longTasks') });
}
writeFileSync(OUT, JSON.stringify({ table, all }, null, 2));
console.log(JSON.stringify(table, null, 2));
process.exit(0);
