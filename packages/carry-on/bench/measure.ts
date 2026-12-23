import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { build } from 'esbuild';
import { gitAt } from '../src/git';
import { runWorker } from '../src/runner';
import { snapshotOf } from '../src/snapshot';

enum Mode {
  Baseline = 'baseline',
  InProcess = 'in-process',
  Worker = 'worker'
}

enum Load {
  Normal = 'normal',
  SlowMachine = 'slow-machine-4x'
}

const REPO = process.argv[2];
const RUN_MS = 10_000;
const REPEATS = 3;
const EDIT_EVERY_MS = 1_500;
const PING_EVERY_MS = 10;
const SLOWDOWN = 4;
const NS_PER_MS = 1e6;
const EDITED_FILES = 5;

const percentile = (sorted: number[], at: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))] ?? 0;

const round = (value: number): number => Math.round(value * 100) / 100;

function hogs(count: number): ChildProcess[] {
  return Array.from({ length: count }, () => spawn(process.execPath, ['-e', 'for(;;){}'], { stdio: 'ignore' }));
}

function client(port: number): ChildProcess {
  const code = `
    const rtts = [];
    const stop = Date.now() + ${RUN_MS};
    const ping = () => {
      if (Date.now() > stop) { process.stdout.write(JSON.stringify(rtts)); return; }
      const started = performance.now();
      fetch('http://127.0.0.1:${port}/ping').then((r) => r.text()).then(() => { rtts.push(performance.now() - started); setTimeout(ping, ${PING_EVERY_MS}); });
    };
    ping();
  `;

  return spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
}

function edit(round: number): void {
  const tracked = execFileSync('git', ['ls-files', '*.ts'], { cwd: REPO, encoding: 'utf8' }).split('\n').filter(Boolean);
  for (let at = 0; at < EDITED_FILES; at++) {
    appendFileSync(join(REPO, tracked[(round * 37 + at * 101) % tracked.length]), `\n// edit ${round}\n`);
  }
  writeFileSync(join(REPO, `.feega-bench-${round % 3}.json`), JSON.stringify({ round }));
}

function reset(): void {
  execFileSync('git', ['checkout', '--', '.'], { cwd: REPO });
  execFileSync('git', ['clean', '-fdq'], { cwd: REPO });
  rmSync(join(REPO, '.git', 'feega-carry-index'), { force: true });
}

async function scenario(mode: Mode, load: Load, launch: string[]) {
  reset();
  const busy = load === Load.SlowMachine ? hogs(cpus().length * (SLOWDOWN - 1)) : [];
  const server = createServer((_request, response) => {
    response.end(JSON.stringify(Array.from({ length: 2000 }, (_, i) => ({ i }))));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const loop = monitorEventLoopDelay({ resolution: 10 });
  loop.enable();
  const pinging = client(port);
  const out: Buffer[] = [];
  pinging.stdout?.on('data', (chunk: Buffer) => out.push(chunk));
  const finished = new Promise<void>((resolve) => pinging.on('close', () => resolve()));

  const durations: number[] = [];
  let previousTree: string | null = null;
  const stopAt = Date.now() + RUN_MS;
  for (let turn = 0; Date.now() + EDIT_EVERY_MS < stopAt; turn++) {
    await new Promise((resolve) => setTimeout(resolve, EDIT_EVERY_MS));
    if (mode === Mode.Baseline) {
      continue;
    }

    edit(turn);
    const started = Date.now();
    if (mode === Mode.InProcess) {
      previousTree = (await snapshotOf(gitAt(REPO), { previousTree })).tree;
    } else {
      const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).trim();
      previousTree = (await runWorker(launch, { cwd: REPO, base: head, project: 'p', place: 'bench', previousTree }, new AbortController().signal)).tree;
    }
    durations.push(Date.now() - started);
  }

  await finished;
  loop.disable();
  server.close();
  busy.forEach((hog) => hog.kill('SIGKILL'));
  const rtts = (JSON.parse(Buffer.concat(out).toString()) as number[]).sort((a, b) => a - b);
  const warm = durations.slice(1).sort((a, b) => a - b);

  return {
    mode,
    load,
    requests: rtts.length,
    'response p50 ms': round(percentile(rtts, 0.5)),
    'response p99 ms': round(percentile(rtts, 0.99)),
    'response max ms': round(rtts.at(-1) ?? 0),
    'input delay p99 ms': round(loop.percentile(99) / NS_PER_MS),
    'input delay max ms': round(loop.max / NS_PER_MS),
    'snapshot cold ms': durations[0] ?? null,
    'snapshot warm median ms': warm.length ? percentile(warm, 0.5) : null
  };
}

type Result = Awaited<ReturnType<typeof scenario>>;

const medianOf = (rows: Result[], key: keyof Result): number | string | null => {
  const values = rows.map((row) => row[key]).filter((value): value is number => typeof value === 'number').sort((a, b) => a - b);

  return values.length ? values[Math.floor(values.length / 2)] : null;
};

async function main(): Promise<void> {
  const scratch = mkdtempSync(join(tmpdir(), 'feega-bench-'));
  const outfile = join(scratch, 'worker.mjs');
  await build({ entryPoints: [join(__dirname, '../src/worker-main.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
  const launch = [process.execPath, outfile];

  for (const load of [Load.Normal, Load.SlowMachine]) {
    const rows: Record<string, Result[]> = {};
    for (let repeat = 0; repeat < REPEATS; repeat++) {
      for (const mode of [Mode.Baseline, Mode.InProcess, Mode.Worker]) {
        (rows[mode] ??= []).push(await scenario(mode, load, launch));
      }
    }
    for (const [mode, results] of Object.entries(rows)) {
      const keys = Object.keys(results[0]).filter((key) => key !== 'mode' && key !== 'load') as (keyof Result)[];
      console.log(JSON.stringify({ mode, load, ...Object.fromEntries(keys.map((key) => [key, medianOf(results, key)])) }));
    }
  }

  reset();
  rmSync(scratch, { recursive: true, force: true });
}

main();
