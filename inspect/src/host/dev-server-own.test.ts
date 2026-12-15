import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startDev, stopSpawned, type Running, type StartHooks } from './dev-server';
import { InstallPolicy } from './install-policy';

const LAUNCHER = mkdtempSync(join(tmpdir(), 'feega-launcher-'));
const PAGE = `node -e "require('http').createServer((q,r)=>{r.setHeader('content-type','text/html');r.end('<h1>'+process.pid+'</h1>')}).listen(process.env.PORT,'127.0.0.1')"`;
const theirs: number[] = [];

const hooks = () => ({ log: vi.fn(), installing: vi.fn(), waiting: vi.fn(), spawned: vi.fn(), declined: vi.fn(), install: InstallPolicy.Skip, signal: new AbortController().signal }) satisfies StartHooks;

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

afterEach(() => {
  stopSpawned();
  theirs.splice(0).forEach((pid) => process.kill(pid));
});

describe('an app whose dev server the user already runs', () => {
  it('starts its own dev server instead of attaching to the running one', async () => {
    const root = mkdtempSync(join(tmpdir(), 'feega-own-'));
    mkdirSync(join(root, 'node_modules'));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'own', scripts: { dev: PAGE } }));
    const port = await freePort();
    const running = spawn('sh', ['-c', PAGE], { cwd: root, env: { ...process.env, PORT: String(port) } });
    theirs.push(running.pid!);
    await new Promise((resolve) => setTimeout(resolve, 800));

    const out = (await startDev(root, LAUNCHER, hooks(), '', undefined, null, port)) as Running;

    expect(out.attached).not.toBe(true);
    expect(out.upstream).not.toContain(`:${port}/`);
  });
});
