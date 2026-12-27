import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Dropped, runWorker } from './runner';
import { realRepo, type RealRepo } from './testing/real-repo';
import type { WorkerAsk } from './worker';

const MAX_NICE = 19;
const POLL_MS = 20;
const POLL_TRIES = 100;
const BOARD = '.feega/boards/home/board.json';

let scratch = '';
let bundled: string[] = [];
const repos: RealRepo[] = [];

beforeAll(async () => {
  scratch = mkdtempSync(join(tmpdir(), 'feega-worker-'));
  const outfile = join(scratch, 'worker.mjs');
  await build({ entryPoints: [join(__dirname, 'worker-main.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'silent' });
  bundled = [process.execPath, outfile];
});

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

afterEach(() => repos.splice(0).forEach((repo) => repo.discard()));

function repoWith(files: Record<string, string>) {
  const repo = realRepo(files);
  repos.push(repo);

  return repo;
}

const askFor = (repo: RealRepo, extra: Partial<WorkerAsk> = {}): WorkerAsk => ({ cwd: repo.dir, base: repo.sync(['rev-parse', 'HEAD']).trim(), project: 'p1', place: 'laptop-1', previousTree: null, ...extra });

const exists = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
};

describe('a snapshot made in its own process', () => {
  it('answers what the person changed, ready to send', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    repo.write(BOARD, 'board\n');

    const answer = await runWorker(bundled, askFor(repo), new AbortController().signal);

    expect(answer.changed).toBe(true);
    expect(answer.body?.files.map((file) => file.path)).toEqual([BOARD]);
  });

  it('answers nothing to send when the tree is the one seen last', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    repo.write(BOARD, 'board\n');
    const first = await runWorker(bundled, askFor(repo), new AbortController().signal);

    const again = await runWorker(bundled, askFor(repo, { previousTree: first.tree }), new AbortController().signal);

    expect(again).toMatchObject({ changed: false, body: null, tree: first.tree });
  });

  it.skipIf(process.platform === 'win32')('runs at the lowest priority, so the editor always wins', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });

    const answer = await runWorker(bundled, askFor(repo), new AbortController().signal);

    expect(answer.priority).toBeGreaterThanOrEqual(MAX_NICE);
  });

  it.skipIf(process.platform === 'win32')('is killed when it is dropped, and says so', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    const pidFile = join(scratch, 'pid');
    const sleeper = [process.execPath, '-e', `require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => {}, 60000);`];
    const controller = new AbortController();
    const running = runWorker(sleeper, askFor(repo), controller.signal);
    for (let tries = 0; !existsSync(pidFile) && tries < POLL_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    const pid = Number(readFileSync(pidFile, 'utf8'));

    controller.abort();

    await expect(running).rejects.toBeInstanceOf(Dropped);
    for (let tries = 0; exists(pid) && tries < POLL_TRIES; tries++) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    expect(exists(pid)).toBe(false);
  });

  it('does not even start when it was dropped before', async () => {
    const repo = repoWith({ 'a.txt': 'a\n' });
    const controller = new AbortController();
    controller.abort();

    await expect(runWorker(bundled, askFor(repo), controller.signal)).rejects.toBeInstanceOf(Dropped);
  });

  it('fails with what the worker said when it cannot make the snapshot', async () => {
    const notARepo = mkdtempSync(join(tmpdir(), 'feega-not-git-'));
    try {
      await expect(runWorker(bundled, { cwd: notARepo, base: null, project: 'p1', place: 'x', previousTree: null }, new AbortController().signal)).rejects.toThrow(/not a git repository/i);
    } finally {
      rmSync(notARepo, { recursive: true, force: true });
    }
  });
});
