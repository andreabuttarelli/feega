import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ENV_PRINT_ENV, ENV_PRINT_FILE, REJOIN_BODY_ENV, REJOIN_FILE, REJOIN_TIMEOUT_SECONDS, SITE_LINE_FILE, rejoinScript, sleptRunWipe } from './bootstrap';

const MACHINE_ROOT = '/vercel';
const EDITOR_PORT = '4701';
const PRINT = 'print-of-the-env';
const BODY = '{"sid":"sid2","hostToken":"tok2","url":"https://x.test/s/sid2","expiresAt":"2030-01-01T00:00:00.000Z"}';
const TOKEN = 'machine-only-token';

const cleanups: (() => void)[] = [];

afterEach(() => cleanups.splice(0).forEach((clean) => clean()));

enum Host {
  Answers = 200,
  Refuses = 409,
  Silent = 0
}

type Seen = { auth: string | undefined; body: string }[];

async function machine(host: Host, over: { print?: string; hostAlive?: boolean; site?: Host } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'feega-rejoin-'));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'date'), '#!/bin/sh\necho 1700000000000000000\n');
  chmodSync(join(bin, 'date'), 0o755);
  const at = (path: string) => path.replace(MACHINE_ROOT, root);

  writeFileSync(at(REJOIN_FILE), `${TOKEN}\n`);
  writeFileSync(at(ENV_PRINT_FILE), `${over.print ?? PRINT}\n`);
  const alive = spawn('sleep', ['30']);
  writeFileSync(at('/vercel/feega.pid'), String(over.hostAlive === false ? 999_999 : alive.pid));

  const seen: Seen = [];
  const sockets = new Set<Socket>();
  const server: Server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      seen.push({ auth: request.headers.authorization, body });
      if (host !== Host.Silent) {
        response.writeHead(host).end();
      }
    });
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = String((server.address() as { port: number }).port);

  let siteServer: Server | null = null;
  if (over.site !== undefined) {
    siteServer = createServer((_request, response) => {
      if (over.site !== Host.Silent) {
        response.writeHead(over.site!).end('ok');
      }
    });
    siteServer.on('connection', (socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
    });
    await new Promise<void>((resolve) => siteServer!.listen(0, '127.0.0.1', resolve));
    const sitePort = (siteServer.address() as { port: number }).port;
    writeFileSync(at('/vercel/feega.log'), `feega: started the dev server app on http://127.0.0.1:${sitePort}/\n`);
    writeFileSync(at('/vercel/.feega-stage'), 'ready\n');
  }

  cleanups.push(() => {
    alive.kill();
    sockets.forEach((socket) => socket.destroy());
    server.close();
    siteServer?.close();
    rmSync(root, { recursive: true, force: true });
  });

  const exec = (script: string) =>
    new Promise<{ code: number | null; ms: number }>((resolve) => {
      const started = Date.now();
      const rewritten = script.replaceAll(MACHINE_ROOT, root).replaceAll(`:${EDITOR_PORT}/`, `:${port}/`);
      const child = spawn('bash', ['-c', rewritten], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, [REJOIN_BODY_ENV]: BODY, [ENV_PRINT_ENV]: PRINT } });
      child.on('close', (code) => resolve({ code, ms: Date.now() - started }));
    });

  return {
    wipe: () => exec(sleptRunWipe()),
    run: () => exec(rejoinScript()),
    seen,
    at,
    marks: () => readFileSync(at('/vercel/.feega-marks'), 'utf8')
  };
}

describe('asking a running host for the new share session', () => {
  it('posts the new session with the machine token, and succeeds when the host takes it', async () => {
    const world = await machine(Host.Answers);

    const done = await world.run();

    expect(done.code).toBe(0);
    expect(world.seen).toEqual([{ auth: `Bearer ${TOKEN}`, body: BODY }]);
    expect(readFileSync(world.at('/vercel/feega.log'), 'utf8')).toContain('feega: share live');
  });

  it('starts the marks of this opening over, so the timing is not the last one', async () => {
    const world = await machine(Host.Answers);

    await world.run();

    expect(world.marks().split('\n').filter(Boolean).map((line) => line.split(' ')[0])).toEqual(['begin', 'reopen', 'host', 'site']);
  });

  it('does not ask a host whose process is gone, so the caller restarts it', async () => {
    const world = await machine(Host.Answers, { hostAlive: false });

    const done = await world.run();

    expect(done.code).not.toBe(0);
    expect(world.seen).toEqual([]);
  });

  it('does not ask a host that started with other keys than the project has now', async () => {
    const world = await machine(Host.Answers, { print: 'print-of-older-keys' });

    const done = await world.run();

    expect(done.code).not.toBe(0);
    expect(world.seen).toEqual([]);
  });

  it('fails when the host refuses the share', async () => {
    const world = await machine(Host.Refuses);

    expect((await world.run()).code).not.toBe(0);
  });

  it('gives up on a host that does not answer, after the seconds it was given', async () => {
    const world = await machine(Host.Silent);

    const done = await world.run();

    expect(done.code).not.toBe(0);
    expect(done.ms).toBeLessThan((REJOIN_TIMEOUT_SECONDS + 1) * 1000);
  });

  it('keeps the site line across sleptRunWipe and succeeds when the site answers', async () => {
    const world = await machine(Host.Answers, { site: Host.Answers });

    await world.wipe();
    expect(existsSync(world.at('/vercel/.feega-stage'))).toBe(false);
    expect(existsSync(world.at('/vercel/feega.log'))).toBe(false);
    expect(existsSync(world.at(SITE_LINE_FILE))).toBe(true);

    const done = await world.run();

    expect(done.code).toBe(0);
    expect(readFileSync(world.at('/vercel/feega.log'), 'utf8')).toContain('feega: started the dev server');
    expect(readFileSync(world.at('/vercel/feega.log'), 'utf8')).toContain('feega: share live');
  });

  it('gives up without touching the host when the site does not answer within the timeout', async () => {
    const world = await machine(Host.Answers, { site: Host.Silent });
    await world.wipe();

    const done = await world.run();

    expect(done.code).not.toBe(0);
    expect(world.seen).toEqual([]);
    expect(done.ms).toBeLessThan((REJOIN_TIMEOUT_SECONDS + 1) * 1000);
  });
});
