import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SOURCE = resolve(__dirname, 'process-tree.ts');
const DIES_WITHIN_MS = 3000;

const ENGINE = `
import { spawn } from 'node:child_process';
import { endWithEngine } from ${JSON.stringify(SOURCE)};
const site = spawn('sh', ['-c', 'sleep 300 & echo $!; wait'], { detached: true });
const guard = endWithEngine(site);
site.stdout.on('data', (d) => console.log(JSON.stringify([site.pid, Number(String(d)), guard?.pid])));
process.stdin.on('data', () => site.kill('SIGKILL'));
`;

const pids: number[] = [];

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const living = () => pids.filter(alive).length;

afterEach(() => {
  pids.splice(0).forEach((pid) => alive(pid) && process.kill(pid, 'SIGKILL'));
});

async function engine() {
  const file = join(mkdtempSync(join(tmpdir(), 'feega-guard-')), 'engine.mts');
  writeFileSync(file, ENGINE);
  const child = spawn(process.execPath, [file]);
  const started = await new Promise<number[]>((done, fail) => {
    child.stdout.once('data', (d) => done(JSON.parse(String(d))));
    child.once('exit', () => fail(new Error('the engine did not start')));
  });
  pids.push(...started);

  return child;
}

describe.skipIf(process.platform === 'win32')('a dev server without the Vite launcher', () => {
  it('ends with its children when the engine is killed', async () => {
    const child = await engine();
    expect(living()).toBeGreaterThan(1);

    child.kill('SIGKILL');

    await expect.poll(living, { timeout: DIES_WITHIN_MS }).toBe(0);
  });

  it('takes its guard away when it ends first', async () => {
    const child = await engine();
    const [, worker, guard] = pids;
    expect(alive(guard)).toBe(true);

    child.stdin.write('end\n');

    await expect.poll(() => alive(guard), { timeout: DIES_WITHIN_MS }).toBe(false);
    alive(worker) && process.kill(worker, 'SIGKILL');
    child.kill('SIGKILL');
  });
});
