import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const WATCH = resolve(__dirname, '../../launcher/die-with-parent.mjs');
const DIES_WITHIN_MS = 3000;
const POLL_MS = 100;
const TEST_TIMEOUT_MS = 15000;

const SERVER = `
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { dieWithParent } from ${JSON.stringify(WATCH)};
dieWithParent();
const worker = spawn('node', ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
const server = createServer((_, res) => res.end('ok'));
server.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: server.address().port, worker: worker.pid })));
`;

const PARENT = (script: string) => `
import { spawn } from 'node:child_process';
const child = spawn('node', [${JSON.stringify(script)}], { detached: process.platform !== 'win32' });
child.stdout.on('data', (d) => console.log(JSON.stringify({ child: child.pid, ...JSON.parse(String(d)) })));
setInterval(() => {}, 1000);
`;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const accepts = (port: number) =>
  new Promise<boolean>((done) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => (socket.destroy(), done(true)));
    socket.once('error', () => done(false));
  });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function within(ms: number, check: () => Promise<boolean> | boolean) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) {
      return true;
    }
    await sleep(POLL_MS);
  }
  return check();
}

type Started = { child: number; worker: number; port: number };

const parents: ChildProcess[] = [];
const pids: number[] = [];

afterEach(() => {
  parents.splice(0).forEach((p) => p.kill('SIGKILL'));
  pids.splice(0).forEach((pid) => alive(pid) && process.kill(pid, 'SIGKILL'));
});

function launchUnderParent(): Promise<{ parent: ChildProcess; started: Started }> {
  const dir = mkdtempSync(join(tmpdir(), 'feega-orphan-'));
  writeFileSync(join(dir, 'server.mjs'), SERVER);
  writeFileSync(join(dir, 'parent.mjs'), PARENT(join(dir, 'server.mjs')));
  const parent = spawn('node', [join(dir, 'parent.mjs')]);
  parents.push(parent);

  return new Promise((resolveStarted, reject) => {
    parent.stderr?.on('data', (d) => reject(new Error(String(d))));
    parent.stdout?.on('data', (d) => {
      const started = JSON.parse(String(d)) as Started;
      pids.push(started.child, started.worker);
      resolveStarted({ parent, started });
    });
  });
}

describe('the launcher a killed feega started', () => {
  it('dies with its server tree and frees the port when feega gets SIGKILL', async () => {
    const { parent, started } = await launchUnderParent();
    expect(await accepts(started.port)).toBe(true);

    parent.kill('SIGKILL');

    expect(await within(DIES_WITHIN_MS, () => !alive(started.child))).toBe(true);
    expect(await within(DIES_WITHIN_MS, () => !alive(started.worker))).toBe(true);
    expect(await accepts(started.port)).toBe(false);
  }, TEST_TIMEOUT_MS);

  it('keeps serving while feega lives', async () => {
    const { started } = await launchUnderParent();
    await sleep(DIES_WITHIN_MS / 2);

    expect(alive(started.child)).toBe(true);
    expect(await accepts(started.port)).toBe(true);
  }, TEST_TIMEOUT_MS);
});
