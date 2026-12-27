import { spawn } from 'node:child_process';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { endWithEngine } from '../process-tree';

export type FnCall = { root: string; file: string; fn: string; args: unknown[]; env: Record<string, string>; timeoutMs?: number; maxBytes?: number };
export type FnOutcome = { ok: true; value: unknown; ms: number } | { ok: false; message: string; ms: number; detail?: string };
export type FnRunner = (call: FnCall) => Promise<FnOutcome>;

export const FN_TIMEOUT_MS = 15_000;
export const FN_MAX_BYTES = 1_000_000;
const DETAIL_BYTES = 4_000;
const MS_PER_SECOND = 1000;
const RUNNER_FILE = 'runner.mjs';
const TSX = ['node_modules', '.bin', 'tsx'];

const RUNNER_SOURCE = `import { pathToFileURL } from 'node:url';
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const { file, fn, args } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
console.log = console.info = console.debug = (...parts) => console.error(...parts);
const finish = (message) => process.stdout.write(JSON.stringify(message), () => process.exit(0));
try {
  const mod = await import(pathToFileURL(file).href);
  const target = mod[fn] ?? mod.default?.[fn];
  if (typeof target !== 'function') {
    finish({ ok: false, message: 'The file exports no function named "' + fn + '"' });
  } else {
    const value = await target(...args);
    finish({ ok: true, value: value === undefined ? null : value });
  }
} catch (error) {
  finish({ ok: false, message: String(error && error.message ? error.message : error) });
}
`;

const RUNTIMES: Record<string, (root: string) => Promise<string[]>> = {
  '.ts': async (root) => ((await access(join(root, ...TSX)).then(() => true, () => false)) ? [join(root, ...TSX)] : ['node']),
  '.mts': async (root) => RUNTIMES['.ts'](root),
  '.tsx': async (root) => RUNTIMES['.ts'](root),
  '.js': async () => ['node'],
  '.mjs': async () => ['node'],
  '.cjs': async () => ['node']
};

const seconds = (ms: number) => `${ms / MS_PER_SECOND} s`;

function killTree(pid: number | undefined) {
  if (!pid) {
    return;
  }
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });

    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    process.kill(pid, 'SIGKILL');
  }
}

export async function realFnRunner({ root, file, fn, args, env, timeoutMs = FN_TIMEOUT_MS, maxBytes = FN_MAX_BYTES }: FnCall): Promise<FnOutcome> {
  const started = Date.now();
  const took = () => Date.now() - started;
  const runtime = await (RUNTIMES[extname(file)] ?? RUNTIMES['.js'])(root);
  const dir = await mkdtemp(join(tmpdir(), 'feega-fn-'));
  const runner = join(dir, RUNNER_FILE);
  await writeFile(runner, RUNNER_SOURCE);

  return new Promise<FnOutcome>((settle) => {
    const child = spawn(runtime[0], [...runtime.slice(1), runner], { cwd: root, env, detached: process.platform !== 'win32', stdio: ['pipe', 'pipe', 'pipe'] });
    endWithEngine(child);
    let out = Buffer.alloc(0);
    let err = '';
    let verdict: string | null = null;
    const stop = (message: string) => {
      verdict = verdict ?? message;
      killTree(child.pid);
    };
    const timer = setTimeout(() => stop(`Timed out after ${seconds(timeoutMs)}`), timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      out = Buffer.concat([out, chunk]);
      out.length > maxBytes && stop(`The output is over the ${maxBytes} byte limit`);
    });
    child.stderr.on('data', (chunk: Buffer) => void (err = (err + chunk.toString('utf8')).slice(-DETAIL_BYTES)));
    child.on('error', (error) => stop(`Could not start ${runtime[0]}: ${error.message}`));
    child.on('close', () => {
      clearTimeout(timer);
      void rm(dir, { recursive: true, force: true });
      if (verdict) {
        return settle({ ok: false, message: verdict, ms: took(), detail: err });
      }
      try {
        const reply = JSON.parse(out.toString('utf8')) as { ok: boolean; value?: unknown; message?: string };
        settle(reply.ok ? { ok: true, value: reply.value, ms: took() } : { ok: false, message: reply.message ?? 'The function failed', ms: took(), detail: err });
      } catch {
        settle({ ok: false, message: err.trim().split('\n').at(-1) || 'The function did not return JSON', ms: took(), detail: err });
      }
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(JSON.stringify({ file, fn, args }));
  });
}
