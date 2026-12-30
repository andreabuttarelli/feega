import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ASSIGN_PATH, startWaitAssign } from './wait-assign';

const VALID_ENV = {
  FEEGA_SHARE_SID: 'sid-1',
  FEEGA_SHARE_HOST_TOKEN: 'tok-1',
  FEEGA_SHARE_URL: 'https://oh.feega.app/s/sid-1',
  FEEGA_SHARE_EXPIRES_AT: '2030-01-01T00:00:00.000Z',
  FEEGA_CLOUD_PROJECT: 'proj-1',
  FEEGA_OWN_PLANS: 'claude',
  FEEGA_APP_HINT: 'web',
  DATABASE_URL: 'postgres://secret'
};

const cleanups: (() => void)[] = [];

afterEach(() => cleanups.splice(0).forEach((clean) => clean()));

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'feega-wait-assign-'));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));

  return dir;
}

describe('wait-assign', () => {
  it('writes a 0600 key, refuses wrong keys, assigns once, rotates the key, and refuses a second assign', async () => {
    const dir = tempDir();
    const keyFile = join(dir, 'rejoin');
    const env: NodeJS.ProcessEnv = { FEEGA_REJOIN_KEY_FILE: keyFile };

    const waiting = await startWaitAssign({ env, port: 0 });
    cleanups.push(() => void waiting.close());
    const key = readFileSync(keyFile, 'utf8').trim();
    expect(statSync(keyFile).mode & 0o777).toBe(0o600);
    expect(key).toHaveLength(64);

    const url = `http://127.0.0.1:${waiting.port}${ASSIGN_PATH}`;
    const other = await fetch(`http://127.0.0.1:${waiting.port}/`);
    expect(other.status).toBe(404);

    const wrong = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer wrong' }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(wrong.status).toBe(401);

    const ok = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(ok.status).toBe(200);
    expect(await waiting.done).toEqual(VALID_ENV);
    expect(env.FEEGA_SHARE_SID).toBe('sid-1');
    expect(env.FEEGA_CLOUD_PROJECT).toBe('proj-1');
    expect(env.DATABASE_URL).toBe('postgres://secret');

    const rotated = readFileSync(keyFile, 'utf8').trim();
    expect(rotated).toHaveLength(64);
    expect(rotated).not.toBe(key);

    const second = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(second.status).toBe(409);
  });

  it('rejects an invalid body without consuming the waiting state', async () => {
    const dir = tempDir();
    const keyFile = join(dir, 'rejoin');
    const env: NodeJS.ProcessEnv = { FEEGA_REJOIN_KEY_FILE: keyFile };

    const waiting = await startWaitAssign({ env, port: 0 });
    cleanups.push(() => void waiting.close());
    const key = readFileSync(keyFile, 'utf8').trim();
    const url = `http://127.0.0.1:${waiting.port}${ASSIGN_PATH}`;

    const bad = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: { ONLY: 'one' } }) });
    expect(bad.status).toBe(400);

    const ok = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(ok.status).toBe(200);
  });

  it('runs in a real child process, refuses a wrong key, accepts assign, rotates key, and refuses a second assign', async () => {
    const dir = tempDir();
    const keyFile = join(dir, 'rejoin');
    const script = [
      "import { startWaitAssign } from './npx/src/wait-assign';",
      'const w = await startWaitAssign({ env: process.env, port: 0 });',
      'console.log(JSON.stringify({ event: "listening", port: w.port }));',
      'const applied = await w.done;',
      'console.log(JSON.stringify({ event: "assigned", sid: process.env.FEEGA_SHARE_SID, keys: Object.keys(applied).sort() }));',
      'setTimeout(() => w.close(), 500);'
    ].join('\n');

    const child = spawn('bun', ['-e', script], { env: { ...process.env, FEEGA_REJOIN_KEY_FILE: keyFile }, stdio: ['ignore', 'pipe', 'pipe'] });
    cleanups.push(() => child.kill());

    const lines: string[] = [];
    const waitLine = (needle: string) =>
      new Promise<string>((resolve, reject) => {
        const onData = (chunk: Buffer) => {
          const parts = chunk.toString().split('\n').filter(Boolean);
          lines.push(...parts);
          const found = lines.find((line) => line.includes(needle));
          if (found) {
            child.stdout.off('data', onData);
            resolve(found);
          }
        };
        child.stdout.on('data', onData);
        child.once('exit', (code) => reject(new Error(`child exited ${code}`)));
      });

    const { port } = JSON.parse(await waitLine('"listening"')) as { port: number };
    const key = readFileSync(keyFile, 'utf8').trim();
    const url = `http://127.0.0.1:${port}${ASSIGN_PATH}`;

    const wrong = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer wrong' }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(wrong.status).toBe(401);

    const assigned = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(assigned.status).toBe(200);

    const report = JSON.parse(await waitLine('"assigned"')) as { sid: string; keys: string[] };
    expect(report.sid).toBe('sid-1');
    expect(report.keys).toContain('DATABASE_URL');

    const rotated = readFileSync(keyFile, 'utf8').trim();
    expect(rotated).not.toBe(key);

    const second = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ env: VALID_ENV }) });
    expect(second.status).toBe(409);
  });
});
