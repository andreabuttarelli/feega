import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer, request, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buildVisitorAssets } from '../scripts/build-visitor.mjs';
import WebSocket, { WebSocketServer } from 'ws';
import { Audience, signToken, type Claims } from '../../packages/share-protocol/src/token';
import { HOST_VISIT_COOKIE } from '../../packages/share-protocol/src/visitor';
import { SOCKET_PATH, ToView } from '../../inspect/src/messages';

export const SECRET = 'e2e-secret';
export const WEB_ORIGIN = 'http://web.test';
export const LOOPBACK = '127.0.0.1';
export const HOUR_S = 3600;
export const BOOT_MS = 60_000;
export const WAIT_MS = 5000;
export const EDITOR_ECHO = 'editor-got';
export const HTTP_OK = 200;
export const HTTP_FOUND = 302;
export const HTTP_UNAVAILABLE = 503;

export const nowS = () => Math.floor(Date.now() / 1000);
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, LOOPBACK, resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

export const listening = (server: Server) => new Promise<number>((resolve) => server.listen(0, LOOPBACK, () => resolve((server.address() as AddressInfo).port)));

export function localEditor() {
  const server = createServer((_req, res) => res.end('editor'));
  const sockets = new WebSocketServer({ server, path: SOCKET_PATH });
  sockets.on('connection', (socket) => socket.on('message', (data, isBinary) => socket.send(isBinary ? data : JSON.stringify({ kind: ToView.Status, text: EDITOR_ECHO, heard: JSON.parse(String(data)) }))));
  return server;
}

export function localApp() {
  const server = createServer((req, res) => res.end(`app:${req.url}`));
  const sockets = new WebSocketServer({ server, path: '/echo' });
  sockets.on('connection', (socket) => socket.on('message', (data) => socket.send(`echo:${data}`)));
  return server;
}

export type Relay = { port: number; stop: () => void };

type Launch = { command: string; args: string[]; ready: string; stop: () => void };

const varOf = (entry: string) => {
  const at = entry.indexOf(':');

  return [entry.slice(0, at), entry.slice(at + 1)] as const;
};

function wranglerLaunch(port: number, vars: string[]): Launch {
  const flags = [`VISITOR_BASE:localhost:${port}`, `WEB_ORIGIN:${WEB_ORIGIN}`, `RELAY_SIGNING_SECRET:${SECRET}`, ...vars].flatMap((entry) => ['--var', entry]);

  return { command: 'npx', args: ['wrangler', 'dev', '--local', '--ip', LOOPBACK, '--port', String(port), '--inspector-port', '0', '--infer-origin-from-routes', 'false', ...flags], ready: 'Ready on', stop: () => undefined };
}

function containerLaunch(image: string, port: number, vars: string[], volume: string | undefined): Launch {
  const name = `feega-e2e-${port}`;
  const env = [`VISITOR_BASE=localhost:${port}`, `WEB_ORIGIN=${WEB_ORIGIN}`, `RELAY_SIGNING_SECRET=${SECRET}`, ...vars.map((entry) => varOf(entry).join('='))].flatMap((entry) => ['-e', entry]);

  return { command: 'docker', args: ['run', '--rm', '--name', name, '-p', `${LOOPBACK}:${port}:8787`, ...(volume ? ['-v', `${volume}:/data`] : []), ...env, image], ready: 'Listening on', stop: () => void spawnSync('docker', ['stop', '-t', '1', name]) };
}

export async function bootRelay(vars: string[] = [], volume?: string): Promise<Relay> {
  await buildVisitorAssets();
  const port = await freePort();
  const image = process.env.RELAY_E2E_IMAGE;
  const launch = image ? containerLaunch(image, port, vars, volume) : wranglerLaunch(port, vars);
  const child: ChildProcess = spawn(launch.command, launch.args, { cwd: new URL('..', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] });
  const log: string[] = [];
  child.stdout?.on('data', (chunk) => log.push(String(chunk)));
  child.stderr?.on('data', (chunk) => log.push(String(chunk)));
  const deadline = Date.now() + BOOT_MS;
  while (!log.join('').includes(launch.ready) && Date.now() < deadline) {
    await sleep(200);
  }
  if (!log.join('').includes(launch.ready)) {
    launch.stop();
    child.kill();
    throw new Error(`relay did not start:\n${log.join('')}`);
  }
  return { port, stop: () => (launch.stop(), child.kill('SIGTERM')) };
}

const AUDIENCES: Record<Claims['role'], Audience> = { host: Audience.Host, editor: Audience.Visitor, viewer: Audience.Visitor, agent: Audience.Agent };

export const token = (sid: string, role: Claims['role'], sub = 'user-1', name = 'Ada', aud = AUDIENCES[role]) => signToken({ sid, role, sub, org: 'org-1', exp: nowS() + HOUR_S, name, aud }, SECRET);

export const TICKET_TTL_S = 2;

export const hostTicket = (sid: string) => signToken({ sid, role: 'host', sub: 'host-1', org: 'org-1', exp: nowS() + TICKET_TTL_S, sx: nowS() + HOUR_S, name: 'Host', aud: Audience.Host }, SECRET);

export const ticket = (sid: string, role: Claims['role']) => token(sid, role, 'user-1', 'Ada', Audience.Auth);

export type Reply = { status: number; headers: IncomingMessage['headers']; body: string };

export function get(relay: Relay, sid: string, path: string, headers: Record<string, string> = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request({ host: LOOPBACK, port: relay.port, path, headers: { host: `${sid}.localhost:${relay.port}`, ...headers } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

export const cookieOf = async (sid: string, role: Claims['role'], sub?: string, name?: string) => `${HOST_VISIT_COOKIE}=${await token(sid, role, sub, name)}`;

export type Visitor = { socket: WebSocket; inbox: string[] };

export async function openVisitor(relay: Relay, sid: string, path: string, cookie: string): Promise<Visitor> {
  const socket = new WebSocket(`ws://${LOOPBACK}:${relay.port}${path}`, { headers: { host: `${sid}.localhost:${relay.port}`, cookie } });
  const inbox: string[] = [];
  socket.on('message', (data) => inbox.push(String(data)));
  await new Promise<void>((resolve, reject) => {
    socket.on('open', resolve);
    socket.on('unexpected-response', (_req, res) => reject(new Error(`refused ${res.statusCode}`)));
    socket.on('error', reject);
  });
  return { socket, inbox };
}

export async function until<T>(read: () => T | undefined): Promise<T> {
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    const value = read();
    if (value !== undefined) {
      return value;
    }
    await sleep(50);
  }
  throw new Error('timed out');
}

export async function replyWhere(read: () => Promise<Reply>, status: number): Promise<Reply> {
  const deadline = Date.now() + WAIT_MS;
  let reply = await read();
  while (reply.status !== status && Date.now() < deadline) {
    await sleep(50);
    reply = await read();
  }
  return reply;
}
