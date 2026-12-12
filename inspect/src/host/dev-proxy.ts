import { readFile } from 'node:fs/promises';
import { createServer, request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders, type ServerResponse } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { connect } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { join } from 'node:path';
import bridgeFiles from './bridge-files.json';
import { FeegaServer, feegaHeaders } from './feega-server';
import type { CookieJar } from './cookie-jar';
import { locationInProxy, pageInProxy, sharedOrigins, type ExternalOrigins } from './external-origins';
import { requestHeaders, responseHeaders, type Origins } from './preview-headers';

export const BRIDGE_PATH = '/__feega/';

const HOST = '127.0.0.1';
const HTML = /text\/html|application\/xhtml\+xml/;
const BRIDGE_FILES = new Set<string>(bridgeFiles);
const SCRIPT = `<script type="module" src="${BRIDGE_PATH}bridge.js"></script>`;
const DROPPED = ['content-length', 'content-encoding', 'transfer-encoding', 'content-security-policy', 'content-security-policy-report-only', 'x-frame-options'];
const HTTPS_PORT = 443;
const HTTP_PORT = 80;
const POLICY_META = /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi;

export type Stamp = (html: string) => Promise<string>;

export enum PageBridge {
  Inject = 'inject',
  Present = 'present'
}

export enum ProxyRole {
  Project = 'project',
  External = 'external'
}

export type ProxyOptions = { variant?: string; bridge?: PageBridge; role?: ProxyRole; externals?: ExternalOrigins; jar?: CookieJar };

export const VARIANT_HEADER = 'x-feega-variant';

const PLACEMENTS: { find: RegExp; place: (found: string) => string }[] = [
  { find: /<\/head>/i, place: (found) => `${SCRIPT}${found}` },
  { find: /<body[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /<html[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /^\s*<!doctype[^>]*>/i, place: (found) => `${found}${SCRIPT}` }
];

export function withBridge(html: string): string {
  const page = html.replace(POLICY_META, '');
  const placement = PLACEMENTS.find(({ find }) => find.test(page));

  return placement ? page.replace(placement.find, placement.place) : `${SCRIPT}${page}`;
}

const bridgeFileOf = (url: string | undefined): string | null => {
  const name = url?.startsWith(BRIDGE_PATH) ? url.slice(BRIDGE_PATH.length).split('?')[0] : '';
  return BRIDGE_FILES.has(name) ? name : null;
};

async function serveBridge(dir: string, name: string, res: ServerResponse) {
  const body = await readFile(join(dir, name)).catch(() => null);
  if (!body) {
    res.writeHead(404, feegaHeaders(FeegaServer.Proxy)).end();
    return;
  }
  res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) }).end(body);
}

const portOf = (target: URL) => Number(target.port) || (target.protocol === 'https:' ? HTTPS_PORT : HTTP_PORT);

const requestOf = (target: URL) => (target.protocol === 'https:' ? httpsRequest : httpRequest);

const dial = (target: URL, onOpen: () => void) =>
  target.protocol === 'https:' ? tlsConnect({ port: portOf(target), host: target.hostname, servername: target.hostname }, onOpen) : connect(portOf(target), target.hostname, onOpen);

const SEEN_ELSEWHERE = ['location', 'content-location'];

function inProxies(headers: OutgoingHttpHeaders, externals: ExternalOrigins): OutgoingHttpHeaders {
  const moved = SEEN_ELSEWHERE.filter((name) => typeof headers[name] === 'string').map((name) => [name, locationInProxy(String(headers[name]), externals)]);

  return { ...headers, ...Object.fromEntries(moved) };
}

function senderOf(options: ProxyOptions, target: URL, url: string | undefined, sent: IncomingHttpHeaders): OutgoingHttpHeaders {
  const jar = options.jar;
  if (options.role !== ProxyRole.External || !jar) {
    return sent;
  }
  const { cookie: _browser, ...rest } = sent;
  const cookie = jar.header(new URL(url ?? '/', target));

  return { ...rest, ...(sent.origin ? { origin: target.origin } : {}), ...(cookie ? { cookie } : {}) };
}

function repliedTo(options: ProxyOptions, target: URL, url: string | undefined, reply: IncomingMessage, headers: OutgoingHttpHeaders): OutgoingHttpHeaders {
  if (options.role !== ProxyRole.External || !options.jar) {
    return headers;
  }
  options.jar.store(reply.headers['set-cookie'] ?? [], new URL(url ?? '/', target));
  const { 'set-cookie': _kept, ...rest } = headers;

  return rest;
}

function forward(origins: Origins, stamp: Stamp, options: ProxyOptions, req: IncomingMessage, res: ServerResponse) {
  const target = origins.app;
  const externals = options.externals ?? sharedOrigins;
  const headers = { ...senderOf(options, target, req.url, requestHeaders(req.headers, origins)), host: target.host, 'accept-encoding': 'identity', ...(options.variant ? { [VARIANT_HEADER]: options.variant } : {}) };
  const upstream = requestOf(target)({ host: target.hostname, port: portOf(target), path: req.url, method: req.method, headers }, (reply) => {
    const replyHeaders = repliedTo(options, target, req.url, reply, inProxies(responseHeaders(reply.headers, origins), externals));
    if (!HTML.test(String(reply.headers['content-type'] ?? ''))) {
      res.writeHead(reply.statusCode ?? 502, { ...replyHeaders, ...feegaHeaders(FeegaServer.Proxy) });
      reply.pipe(res);
      return;
    }
    const chunks: Buffer[] = [];
    reply.on('data', (c: Buffer) => chunks.push(c));
    reply.on('end', async () => {
      const headers = { ...Object.fromEntries(Object.entries(replyHeaders).filter(([k]) => !DROPPED.includes(k))), ...feegaHeaders(FeegaServer.Proxy) };
      const page = Buffer.concat(chunks).toString('utf8');
      const stamped = pageInProxy(await stamp(page).catch(() => page), externals);
      res.writeHead(reply.statusCode ?? 200, headers).end(options.bridge === PageBridge.Present ? stamped : withBridge(stamped));
    });
  });
  upstream.on('error', () => res.writeHead(502, feegaHeaders(FeegaServer.Proxy)).end());
  req.pipe(upstream);
}

const unstamped: Stamp = async (html) => html;

export async function devProxy(targetUrl: string, bridgeDir: string, stamp: Stamp = unstamped, options: ProxyOptions = {}): Promise<{ url: string; close: () => void }> {
  const target = new URL(targetUrl);
  const origins: Origins = { app: target, preview: '' };
  const server = createServer((req, res) => {
    const bridgeFile = bridgeFileOf(req.url);
    if (bridgeFile) {
      serveBridge(bridgeDir, bridgeFile, res);
      return;
    }
    forward(origins, stamp, options, req, res);
  });

  server.on('upgrade', (req, socket, head) => {
    const upstream = dial(target, () => {
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`, ...Object.entries(req.headers).map(([k, v]) => `${k}: ${k === 'host' ? target.host : v}`)];
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  await new Promise<void>((resolve) => server.listen(0, HOST, resolve));
  const { port } = server.address() as { port: number };
  origins.preview = `http://${HOST}:${port}`;
  return { url: `${origins.preview}/`, close: () => (server.closeAllConnections(), server.close()) };
}
