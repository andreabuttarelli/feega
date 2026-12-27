import { spawn, spawnSync } from 'node:child_process';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { devProxy } from './dev-proxy';
import { MAX_WAITING_BYTES } from './socket-relay';

const HMR = 'vite-hmr';
const CHUNK = Buffer.alloc(4 * 1024 * 1024);
const PROXY = fileURLToPath(new URL('./dev-proxy.ts', import.meta.url));
const IN_BUN = `const { devProxy } = await import(process.env.PROXY); console.log((await devProxy(process.env.APP, process.env.BRIDGE)).url);`;
const hasBun = spawnSync('bun', ['--version']).status === 0;

const undo: (() => void)[] = [];

afterEach(() => undo.splice(0).forEach((step) => step()));

async function inNode(app: string): Promise<string> {
  const proxy = await devProxy(app, tmpdir());
  undo.push(proxy.close);

  return proxy.url;
}

async function inBun(app: string): Promise<string> {
  const host = spawn('bun', ['-e', IN_BUN], { env: { ...process.env, PROXY, APP: app, BRIDGE: tmpdir() }, stdio: ['ignore', 'pipe', 'inherit'] });
  undo.push(() => void host.kill());

  return new Promise((resolve) => host.stdout.once('data', (line) => resolve(String(line).trim())));
}

async function devServer() {
  const seen: { url?: string; headers: IncomingHttpHeaders }[] = [];
  const heard: string[] = [];
  const server = createServer();
  const sockets = new WebSocketServer({ server, verifyClient: ({ req }: { req: { url?: string } }) => req.url !== '/refused' });
  sockets.on('connection', (socket, request) => {
    seen.push({ url: request.url, headers: request.headers });
    socket.on('message', (data) => heard.push(String(data)));
    socket.send('connected');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  undo.push(() => (sockets.clients.forEach((client) => client.terminate()), server.close()));

  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, heard, open: () => sockets.clients.size, tell: (data: string | Buffer) => sockets.clients.forEach((client) => client.send(data)), drop: () => sockets.clients.forEach((client) => client.close(1001)) };
}

function pageOn(proxy: string, path = '?token=abc') {
  const socket = new WebSocket(`${proxy.replace('http', 'ws')}${path}`, HMR, { origin: proxy.slice(0, -1), headers: { cookie: 'sid=1' } });
  const heard: { data: string; binary: boolean }[] = [];
  let ended = false;
  socket.on('message', (data, binary) => heard.push({ data: String(data), binary }));
  socket.on('error', () => undefined);
  socket.on('close', () => (ended = true));
  undo.push(() => socket.terminate());

  return { socket, heard, ended: () => ended };
}

describe.each([
  { host: 'Node', start: inNode, skip: false },
  { host: 'Bun', start: inBun, skip: !hasBun }
])('the live update socket through a preview served by $host', ({ start, skip }) => {
  it.skipIf(skip)('carries every change to every open page, and what a page says back', async () => {
    const app = await devServer();
    const proxy = await start(app.url);
    const pages = [pageOn(proxy), pageOn(proxy)];
    await expect.poll(() => pages.map((page) => page.heard.length)).toEqual([1, 1]);

    app.tell('update');
    app.tell(Buffer.from('bytes'));
    pages[0].socket.send('from the page');

    const all = [{ data: 'connected', binary: false }, { data: 'update', binary: false }, { data: 'bytes', binary: true }];
    await expect.poll(() => pages.map((page) => page.heard)).toEqual([all, all]);
    await expect.poll(() => app.heard).toEqual(['from the page']);
    expect(pages[0].socket.protocol).toBe(HMR);
    expect(app.seen[0]).toMatchObject({ url: '/?token=abc', headers: { host: new URL(app.url).host, origin: proxy.slice(0, -1), cookie: 'sid=1', 'sec-websocket-protocol': HMR } });
  });

  it.skipIf(skip)('ends for the page when the dev server ends it or refuses it', async () => {
    const app = await devServer();
    const proxy = await start(app.url);
    const page = pageOn(proxy);
    const refused = pageOn(proxy, 'refused');
    await expect.poll(() => page.heard.length).toBe(1);

    app.drop();

    await expect.poll(page.ended).toBe(true);
    await expect.poll(refused.ended).toBe(true);
    expect(refused.heard).toEqual([]);
  });

  it.skipIf(skip)('lets go of a page that stopped reading, instead of keeping all it missed', async () => {
    const app = await devServer();
    const page = pageOn(await start(app.url));
    await expect.poll(() => page.heard.length).toBe(1);
    page.socket.pause();

    for (let sent = 0; sent < MAX_WAITING_BYTES * 2; sent += CHUNK.length) {
      app.tell(CHUNK);
    }

    await expect.poll(app.open, { timeout: 8000 }).toBe(0);
  }, 12_000);
});
