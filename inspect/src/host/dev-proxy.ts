import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { createServer, request as httpRequest, type Server, type IncomingHttpHeaders, type IncomingMessage, type OutgoingHttpHeaders, type ServerResponse } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { connect } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { join } from 'node:path';
import bridgeFiles from './bridge-files.json';
import { FeegaServer, SHARE_LANE, feegaHeaders } from './feega-server';
import { CookieJar } from './chrome-session/jar';
import { isLoopback, locationInProxy, pageInProxy, sharedOrigins, type ExternalOrigins } from './external-origins';
import type { OriginCookies } from './origin-cookies';
import { OPEN_EXTERNAL } from '../messages';
import { landedOnLogin } from '../login-page';
import { oauthReady, readOauthCookies, type CarriedCookie } from './oauth-return';
import { answerFolder } from './html-frames';
import { rejectsRequest } from './local-guard';
import type { OriginPorts } from './preview-origin';
import { visitorPolicy } from './visitor-policy';
import { inPreview, requestHeaders, responseHeaders, type Origins } from './preview-headers';
import { heldPages } from './page-holds';

export const BRIDGE_PATH = '/__feega/';

const HOST = '127.0.0.1';
const HTTP_OK = 200;
const HTTP_NOT_MODIFIED = 304;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const CACHE_REVALIDATE = 'no-cache';
const HTML = /text\/html|application\/xhtml\+xml/;
const BRIDGE_FILES = new Set<string>(bridgeFiles);
const SCRIPT = `<script type="module" src="${BRIDGE_PATH}bridge.js"></script>`;
const DROPPED = ['content-length', 'content-encoding', 'transfer-encoding', 'content-security-policy', 'content-security-policy-report-only', 'x-frame-options'];
const REWRITTEN_PAGE_VALIDATORS = ['etag', 'last-modified', 'expires', 'age'];
const PAGE_CONDITIONS = ['if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since', 'if-range'];
const HTTPS_PORT = 443;
const HTTP_PORT = 80;
const NOSCRIPT = /<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi;
const POLICY_META = /<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi;

export type LoginListener = (path: string) => void;

const DOCUMENT_DESTINATIONS = new Set(['document', 'iframe']);

const isPageLoad = (headers: IncomingMessage['headers']) => DOCUMENT_DESTINATIONS.has(String(headers['sec-fetch-dest'] ?? '')) || String(headers.accept ?? '').includes('text/html');

const STARTING_STATUSES = new Set([502, 503, 504]);
const NOT_FOUND_STATUS = 404;
const SERVER_ERROR = 500;
const FIRST_COMPILE_STATUSES = new Set([NOT_FOUND_STATUS, SERVER_ERROR]);
const NOT_FOUND_PREVIEW_MARK = 'feega-not-found';
const FIRST_ERROR_STATUS = 400;
const FIRST_COMPILE_MS = 60_000;

type Warmth = { born: number; answeredWell: boolean };

const warmths = new WeakMap<ProxyOptions, Warmth>();

const warmthOf = (options: ProxyOptions): Warmth => {
  const known = warmths.get(options) ?? { born: Date.now(), answeredWell: false };
  warmths.set(options, known);

  return known;
};

const stillCompiling = (options: ProxyOptions, status: number, path: string): boolean => {
  const warmth = warmthOf(options);
  if (status < FIRST_ERROR_STATUS) {
    warmth.answeredWell = true;
  }
  if (status === NOT_FOUND_STATUS && path.includes(NOT_FOUND_PREVIEW_MARK)) {
    return false;
  }

  return FIRST_COMPILE_STATUSES.has(status) && !warmth.answeredWell && Date.now() - warmth.born < (options.firstCompileMs ?? FIRST_COMPILE_MS);
};
const STARTING_RELOAD_MS = 800;
const STARTING_PAGE = `<!doctype html><meta charset="utf-8"><title>starting</title><style>html{background:#141414;color:#8b877f;font:14px system-ui;display:grid;place-items:center;height:100%}</style><body>compiling the first page...</body><script>setTimeout(function(){location.reload()},${STARTING_RELOAD_MS})</script>`;

function reloadWhenUp(res: ServerResponse) {
  res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '1', ...feegaHeaders(FeegaServer.Proxy) }).end(STARTING_PAGE);
}

export type Stamp = (html: string) => Promise<string>;

export enum PageBridge {
  Inject = 'inject',
  Present = 'present'
}

export enum ProxyRole {
  Project = 'project',
  External = 'external'
}

export type ProxyOptions = { variant?: string; bridge?: PageBridge; role?: ProxyRole; externals?: ExternalOrigins; cookies?: OriginCookies; stable?: string; folder?: string; firstCompileMs?: number };

let originPorts: OriginPorts | null = null;

export const useOriginPorts = (ports: OriginPorts | null) => void (originPorts = ports);

async function listenOn(server: Server, wanted: number | null): Promise<void> {
  const open = (port: number) =>
    new Promise<boolean>((resolve) => {
      server.once('error', () => resolve(false));
      server.listen(port, HOST, () => (server.removeAllListeners('error'), resolve(true)));
    });
  if (wanted === null || !(await open(wanted))) {
    await open(0);
  }
}

const OAUTH_WAIT_PATH = '/__feega/oauth-wait';
const HOLD_PATH = '/__feega/hold';
const BROWSER_PAGE_PATH = '/__feega/browser-sign-in';
const BROWSER_COOKIES_PATH = '/__feega/browser-cookies';
const POLL_MS = 200;
const NONCE_BYTES = 16;
const SAFE_BASE = 'http://127.0.0.1';
const HTTP_PROTOCOLS = new Set(['http:', 'https:']);
const WATCH_EVERY_MS = 1000;
const WATCH_FOR_MS = 10 * 60 * 1000;
const CONNECT_MS = 300;
const LOOPBACK_PROBES = [
  { probe: '127.0.0.1', browser: '127.0.0.1' },
  { probe: '::1', browser: 'localhost' },
  { probe: 'localhost', browser: 'localhost' }
];

type BrowserWatch = { cookie: string; born: number };
type ReturnGate = { path: string; next: string | null; hostname: string | null; before: string | null; closed: boolean; browsers: Map<string, BrowserWatch> };

export const VARIANT_HEADER = 'x-feega-variant';

const PLACEMENTS: { find: RegExp; place: (found: string) => string }[] = [
  { find: /<\/head>/i, place: (found) => `${SCRIPT}${found}` },
  { find: /<body[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /<html[^>]*>/i, place: (found) => `${found}${SCRIPT}` },
  { find: /^\s*<!doctype[^>]*>/i, place: (found) => `${found}${SCRIPT}` }
];

export function withBridge(html: string): string {
  const page = html.replace(POLICY_META, '').replace(NOSCRIPT, '');
  const placement = PLACEMENTS.find(({ find }) => find.test(page));

  return placement ? page.replace(placement.find, placement.place) : `${SCRIPT}${page}`;
}

const bridgeFileOf = (url: string | undefined): string | null => {
  const name = url?.startsWith(BRIDGE_PATH) ? url.slice(BRIDGE_PATH.length).split('?')[0] : '';
  return BRIDGE_FILES.has(name) ? name : null;
};

type CachedAsset = { mtimeMs: number; size: number; etag: string; body: Buffer };

const bridgeCache = new Map<string, CachedAsset>();

const etagOf = (body: Buffer): string => `"${createHash('sha1').update(body).digest('hex')}"`;

const matchesEtag = (header: string | string[] | undefined, etag: string): boolean => {
  const value = Array.isArray(header) ? header.join(',') : header;
  if (!value) {
    return false;
  }

  return value.split(',').some((tag) => {
    const trimmed = tag.trim();
    return trimmed === etag || trimmed === `W/${etag}` || trimmed === '*';
  });
};

async function serveBridge(dir: string, name: string, req: IncomingMessage, res: ServerResponse) {
  const filePath = join(dir, name);
  const info = await stat(filePath).catch(() => null);
  if (!info) {
    res.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Proxy)).end();
    return;
  }
  let entry = bridgeCache.get(filePath);
  if (!entry || entry.mtimeMs !== info.mtimeMs || entry.size !== info.size) {
    const body = await readFile(filePath).catch(() => null);
    if (!body) {
      res.writeHead(HTTP_NOT_FOUND, feegaHeaders(FeegaServer.Proxy)).end();
      return;
    }
    entry = { mtimeMs: info.mtimeMs, size: info.size, etag: etagOf(body), body };
    bridgeCache.set(filePath, entry);
  }
  if (matchesEtag(req.headers['if-none-match'], entry.etag)) {
    res.writeHead(HTTP_NOT_MODIFIED, { etag: entry.etag, 'cache-control': CACHE_REVALIDATE, ...feegaHeaders(FeegaServer.Proxy) }).end();
    return;
  }
  res.writeHead(HTTP_OK, { 'content-type': 'text/javascript', etag: entry.etag, 'cache-control': CACHE_REVALIDATE, ...feegaHeaders(FeegaServer.Proxy) }).end(entry.body);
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

const REDIRECT_FROM = 300;
const REDIRECT_BELOW = 400;
const MAX_AGE_ZERO = /(?:^|;)\s*max-age\s*=\s*0(?:\s|;|$)/i;

type Carried = { name: string; value: string; path: string };

const keepsCookies = (options: ProxyOptions): options is ProxyOptions & { cookies: OriginCookies } => options.role === ProxyRole.External && options.cookies !== undefined;

function listOf(raws: string | string[] | undefined): string[] {
  if (raws === undefined) {
    return [];
  }

  return Array.isArray(raws) ? raws : [raws];
}

function pairOf(raw: string): (Carried & { drop: boolean }) | null {
  const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
  const pair = parts[0] ?? '';
  const eq = pair.indexOf('=');
  if (eq <= 0) {
    return null;
  }
  const pathPart = parts.find((part) => /^path=/i.test(part));
  const path = pathPart ? pathPart.slice(pathPart.indexOf('=') + 1) || '/' : '/';

  return { name: pair.slice(0, eq).trim(), value: pair.slice(eq + 1), path, drop: MAX_AGE_ZERO.test(raw) };
}

function remember(carried: Carried[], raws: string | string[] | undefined) {
  for (const raw of listOf(raws)) {
    const parsed = pairOf(raw);
    if (!parsed) {
      continue;
    }
    const { drop, ...cookie } = parsed;
    const rest = carried.filter((held) => held.name !== cookie.name);
    carried.splice(0, carried.length, ...rest);
    if (!drop) {
      carried.push(cookie);
    }
  }
}

function pathCovers(cookiePath: string, requestPath: string) {
  return requestPath === cookiePath || requestPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`);
}

const COOKIE_HEADER_BUDGET = 8 * 1024;

function withinBudget(pairs: string[]): string[] {
  const kept: string[] = [];
  let size = 0;
  for (const pair of pairs) {
    if (size + pair.length + 2 > COOKIE_HEADER_BUDGET) {
      continue;
    }
    kept.push(pair);
    size += pair.length + 2;
  }

  return kept;
}

function withCarried(carried: Carried[], existing: string | undefined, requestPath: string): string | undefined {
  const held = existing ? existing.split('; ') : [];
  const names = new Set(held.map((pair) => pair.slice(0, pair.indexOf('=')).trim()));
  const added = carried.filter((cookie) => !names.has(cookie.name) && pathCovers(cookie.path, requestPath)).map((cookie) => `${cookie.name}=${cookie.value}`).reverse();
  const all = withinBudget([...held, ...added]);

  return all.length > 0 ? all.join('; ') : undefined;
}

function headerValue(value: OutgoingHttpHeaders[string]): string | null {
  const raw = Array.isArray(value) ? value[0] : value;

  return typeof raw === 'string' ? raw : null;
}

const RETURN_KEYS = /^(redirect_uri|redirect_to|redirectto|return_to)$/i;

function oauthStart(location: string, origins: Origins): boolean {
  const url = URL.canParse(location) ? new URL(location) : null;
  if (!url) {
    return false;
  }

  return [...url.searchParams].some(([key, value]) => RETURN_KEYS.test(key) && inPreview(value, origins) !== null);
}

function postedSignIn(headers: IncomingMessage['headers'], method: string | undefined): boolean {
  if ((method ?? 'GET').toUpperCase() !== 'POST') {
    return false;
  }
  const accept = String(headers.accept ?? '');

  return accept === '' || accept.includes('text/html') || accept.includes('*/*');
}

function externalDocument(req: IncomingMessage, reply: IncomingMessage, headers: OutgoingHttpHeaders, origins: Origins): string | null {
  const status = reply.statusCode ?? 0;
  const location = headerValue(headers.location);
  const navigation = isPageLoad(req.headers) || String(req.headers['sec-fetch-mode'] ?? '') === 'navigate' || postedSignIn(req.headers, req.method);
  if (!navigation || status < REDIRECT_FROM || status >= REDIRECT_BELOW || !location || !URL.canParse(location)) {
    return null;
  }
  const url = new URL(location);
  if (url.origin === origins.preview || url.origin === origins.app.origin || isLoopback(url.hostname)) {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  return location;
}

function backPath(referer: string | undefined, preview: string): string {
  const url = referer && URL.canParse(referer) ? new URL(referer) : null;
  if (!url || url.origin !== preview) {
    return '/';
  }

  return `${url.pathname}${url.search}` || '/';
}

function attr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

enum BrowserOpen {
  Now = 'now',
  OnClick = 'on-click'
}

function signInPage(url: string, back: string, lead: string, when: BrowserOpen): string {
  const message = JSON.stringify({ type: OPEN_EXTERNAL, url }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sign in</title>
<style>
  body { font: 16px/1.45 system-ui, sans-serif; margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f1ea; color: #1c1915; }
  main { max-width: 28rem; padding: 2rem; }
  button { font: inherit; margin-top: 1rem; }
  p.back { margin-top: 1.5rem; }
</style>
</head>
<body>
<main>
<h1>Sign-in continues in your browser</h1>
<p>${lead}</p>
<button type="button" id="open">Open the sign-in page</button>
<p class="back"><a href="${attr(back)}">Back to the app</a></p>
</main>
<script>
const open = () => parent.postMessage(${message}, '*');
const openNow = ${when === BrowserOpen.Now ? 'true' : 'false'};
if (openNow) open();
document.getElementById('open')?.addEventListener('click', open);
const wait = async () => {
  try {
    const res = await fetch(${JSON.stringify(OAUTH_WAIT_PATH)}, { cache: 'no-store' });
    if (res.status === 200) {
      location.replace(await res.text());
      return;
    }
  } catch {
    setTimeout(wait, ${POLL_MS});
    return;
  }
  setTimeout(wait, ${POLL_MS});
};
wait();
</script>
</body>
</html>`;
}

function adopt(carried: Carried[], cookies: CarriedCookie[]) {
  for (const cookie of cookies) {
    const rest = carried.filter((held) => held.name !== cookie.name);
    carried.splice(0, carried.length, ...rest);
    if (cookie.value) {
      carried.push({ name: cookie.name, value: cookie.value, path: cookie.path || '/' });
    }
  }
}

function accepts(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(CONNECT_MS, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

export async function reachableLoopback(url: string): Promise<string> {
  const parsed = new URL(url);
  if (!isLoopback(parsed.hostname)) {
    return url;
  }

  const port = portOf(parsed);
  const probes = [...LOOPBACK_PROBES.filter(({ browser }) => browser === parsed.hostname), ...LOOPBACK_PROBES.filter(({ browser }) => browser !== parsed.hostname)];
  for (const { probe, browser } of probes) {
    if (await accepts(probe, port)) {
      parsed.hostname = browser;
      return parsed.toString();
    }
  }

  return url;
}

function signInPath(value: string): string {
  const url = new URL(value || '/', 'http://base');
  if (url.search.startsWith('?/')) {
    url.search = '';
  }

  return `${url.pathname}${url.search}` || '/';
}

async function remembered(hostname: string): Promise<string> {
  const cookies = (await readOauthCookies(hostname).catch(() => null)) ?? [];

  return JSON.stringify(cookies);
}

function watchBrowser(carried: Carried[], gate: ReturnGate) {
  const before = gate.before;
  const until = Date.now() + WATCH_FOR_MS;
  const look = async () => {
    if (gate.closed || gate.before !== before || gate.next || Date.now() > until) {
      return;
    }
    await pullSession(carried, gate).catch(() => undefined);
    setTimeout(look, WATCH_EVERY_MS).unref();
  };
  setTimeout(look, WATCH_EVERY_MS).unref();
}

function browserPageOf(start: string, origins: Origins): string {
  const page = new URL(BROWSER_PAGE_PATH, start);
  page.port = new URL(origins.preview).port;
  page.searchParams.set('start', start);

  return page.toString();
}

function cookiesOf(header: string): CarriedCookie[] {
  return header.split(';').map((pair) => pair.trim()).filter((pair) => pair.includes('=')).map((pair) => ({ name: pair.slice(0, pair.indexOf('=')), value: pair.slice(pair.indexOf('=') + 1), path: '/' }));
}

function pruneBrowsers(gate: ReturnGate, now = Date.now()) {
  for (const [id, watch] of gate.browsers) {
    if (now - watch.born > WATCH_FOR_MS) {
      gate.browsers.delete(id);
    }
  }
}

function tookBrowserSession(carried: Carried[], gate: ReturnGate, page: string, header: string): boolean {
  pruneBrowsers(gate);
  const watch = gate.browsers.get(page);
  if (watch === undefined) {
    return false;
  }

  const known = new Set(cookiesOf(watch.cookie).map((cookie) => `${cookie.name}=${cookie.value}`));
  const fresh = cookiesOf(header).filter((cookie) => !known.has(`${cookie.name}=${cookie.value}`));
  gate.browsers.set(page, { cookie: header, born: watch.born });
  if (fresh.length === 0) {
    return false;
  }
  adopt(carried, fresh);
  gate.next = '/';
  oauthReady();

  return true;
}

function httpStart(start: string): string {
  const parsed = URL.canParse(start, SAFE_BASE) ? new URL(start, SAFE_BASE) : null;

  return parsed && HTTP_PROTOCOLS.has(parsed.protocol) ? start : '/';
}

function browserPolicy(nonce: string): string {
  return `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}

function browserPage(start: string, poll: string, nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Feega</title>
<style nonce="${nonce}">
body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 16px/1.5 -apple-system, system-ui, sans-serif; background: #0a0a0a; color: #fafafa; }
main { max-width: 420px; padding: 24px; text-align: center; }
h1 { font-size: 28px; font-weight: 600; letter-spacing: -0.04em; margin: 0 0 12px; }
p { color: #a3a3a3; margin: 0 0 28px; }
button { font: inherit; font-weight: 600; padding: 14px 28px; border: 0; border-radius: 999px; background: #fafafa; color: #0a0a0a; cursor: pointer; }
.done button { display: none; }
</style>
</head>
<body>
<main data-start="${attr(httpStart(start))}" data-poll="${attr(poll)}">
<h1 id="title">Sign in to your app</h1>
<p id="lead">The sign-in opens in a new tab. Keep this one open: it tells Feega when you are in.</p>
<button id="go">Continue to sign in</button>
</main>
<script nonce="${nonce}">
const { start, poll } = document.querySelector('main').dataset;
document.getElementById('go').addEventListener('click', () => window.open(start, '_blank', 'noopener'));
const until = Date.now() + ${WATCH_FOR_MS};
const check = async () => {
  const res = await fetch(poll, { cache: 'no-store', credentials: 'include' }).catch(() => null);
  if (res && res.status === 200) {
    document.body.classList.add('done');
    document.getElementById('title').textContent = 'All set';
    document.getElementById('lead').textContent = 'Feega has your sign-in. Close this tab once you are back in your app.';
  }
  if (Date.now() < until) {
    setTimeout(check, ${POLL_MS * 5});
  }
};
check();
</script>
</body>
</html>`;
}

async function pullSession(carried: Carried[], gate: ReturnGate): Promise<void> {
  if (!gate.hostname || gate.before === null || gate.next) {
    return;
  }

  const now = await remembered(gate.hostname);
  const cookies = JSON.parse(now) as CarriedCookie[];
  if (cookies.length === 0 || now === gate.before) {
    return;
  }

  adopt(carried, cookies);
  gate.next = '/';
  oauthReady();
}

function pageOf(req: IncomingMessage, origins: Origins, posted: boolean): string {
  if (!posted) {
    return req.url ?? '/';
  }

  const referer = headerValue(req.headers.referer);
  const fromPreview = referer && URL.canParse(referer) ? new URL(referer) : null;
  if (fromPreview && fromPreview.origin === origins.preview) {
    return `${fromPreview.pathname}${fromPreview.search}`;
  }

  return '/';
}

async function browserStart(req: IncomingMessage, origins: Origins): Promise<{ url: string; posted: boolean }> {
  const posted = (req.method ?? 'GET') !== 'GET' && (req.method ?? 'GET') !== 'HEAD';
  const origin = new URL(await reachableLoopback(origins.app.origin)).origin;

  return { url: `${origin}${signInPath(pageOf(req, origins, posted))}`, posted };
}

function pageHeaders(replyHeaders: OutgoingHttpHeaders): OutgoingHttpHeaders {
  const kept = Object.fromEntries(Object.entries(replyHeaders).filter(([name]) => name !== 'location' && !DROPPED.includes(name)));

  return { ...kept, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) };
}

function nextOf(location: string | null): string {
  if (!location) {
    return '/';
  }
  if (location.startsWith('/')) {
    return location;
  }
  if (!URL.canParse(location)) {
    return '/';
  }
  const url = new URL(location);

  return `${url.pathname}${url.search}` || '/';
}

function noteReturn(gate: ReturnGate, req: IncomingMessage, path: string, status: number, headers: OutgoingHttpHeaders) {
  const code = new URL(req.url ?? '/', 'http://base').searchParams.has('code');
  if (!gate.path || path !== gate.path || !code || gate.next || status < 200 || status >= 400) {
    return;
  }
  gate.next = nextOf(headerValue(headers.location));
}

function senderOf(options: ProxyOptions, target: URL, url: string | undefined, sent: IncomingHttpHeaders): IncomingHttpHeaders {
  if (!keepsCookies(options)) {
    return sent;
  }
  const { cookie: _browser, ...rest } = sent;
  const cookie = options.cookies.header(new URL(url ?? '/', target));

  return { ...rest, ...(sent.origin ? { origin: target.origin } : {}), ...(cookie ? { cookie } : {}) };
}

function repliedTo(options: ProxyOptions, target: URL, url: string | undefined, reply: IncomingMessage, headers: OutgoingHttpHeaders): OutgoingHttpHeaders {
  if (!keepsCookies(options)) {
    return headers;
  }
  options.cookies.store(reply.headers['set-cookie'] ?? [], new URL(url ?? '/', target));
  const { 'set-cookie': _kept, ...rest } = headers;

  return rest;
}

const remoteVisitor = (headers: IncomingHttpHeaders) => headers[SHARE_LANE] === '1';

function withoutLane(headers: IncomingHttpHeaders): IncomingHttpHeaders {
  const { [SHARE_LANE]: _lane, ...rest } = headers;

  return rest;
}

const ALIAS_HOSTS = new Set(['localhost', '127.0.0.1']);

function addressOf(origins: Origins, req: IncomingMessage): { origins: Origins; synced: boolean } {
  const asked = URL.canParse(`http://${req.headers.host}`) ? new URL(`http://${req.headers.host}`) : null;
  const own = asked !== null && asked.port === new URL(origins.preview).port && ALIAS_HOSTS.has(asked.hostname) && asked.origin !== origins.preview;

  return own ? { origins: { ...origins, preview: asked.origin }, synced: false } : { origins, synced: true };
}

function forward(preview: Origins, jar: CookieJar, carried: Carried[], gate: ReturnGate, logins: LoginListener[], stamp: Stamp, options: ProxyOptions, req: IncomingMessage, res: ServerResponse) {
  const { origins, synced } = addressOf(preview, req);
  const target = origins.app;
  const externals = options.externals ?? sharedOrigins;
  const requestPath = new URL(req.url ?? '/', target).pathname;
  const remote = remoteVisitor(req.headers);
  const inbound = withoutLane(requestHeaders(req.headers, origins));
  isPageLoad(req.headers) && PAGE_CONDITIONS.forEach((name) => delete inbound[name]);
  const base = { ...(remote ? inbound : senderOf(options, target, req.url, inbound)), host: target.host, 'accept-encoding': 'identity', ...(options.variant ? { [VARIANT_HEADER]: options.variant } : {}) };
  const cookie = remote || !synced ? undefined : withCarried(carried, jar.header(typeof base.cookie === 'string' ? base.cookie : undefined, requestPath), requestPath);
  const headers = cookie ? { ...base, cookie } : base;
  const upstream = requestOf(target)({ host: target.hostname, port: portOf(target), path: req.url, method: req.method, headers }, (reply) => {
    if (isPageLoad(req.headers) && (STARTING_STATUSES.has(reply.statusCode ?? 0) || stillCompiling(options, reply.statusCode ?? 0, requestPath))) {
      reply.resume();
      reloadWhenUp(res);
      return;
    }
    if (!remote && synced) {
      jar.yieldTo(reply.headers['set-cookie'] ?? []);
      remember(carried, reply.headers['set-cookie']);
    }
    const path = new URL(req.url ?? '/', target).pathname;
    if (isPageLoad(req.headers) && landedOnLogin({ path, status: reply.statusCode ?? 0, location: reply.headers.location })) {
      logins.forEach((listen) => listen(path));
    }
    const replyHeaders = repliedTo(options, target, req.url, reply, inProxies(responseHeaders(reply.headers, origins), externals));
    noteReturn(gate, req, path, reply.statusCode ?? 0, replyHeaders);
    const away = externalDocument(req, reply, replyHeaders, origins);
    if (away) {
      reply.resume();
      void holdForSignIn(req, res, replyHeaders, away, origins, carried, gate).catch(() => {
        if (!res.headersSent) {
          res.writeHead(502, feegaHeaders(FeegaServer.Proxy)).end();
        }
      });
      return;
    }
    if (!HTML.test(String(reply.headers['content-type'] ?? ''))) {
      res.writeHead(reply.statusCode ?? 502, { ...replyHeaders, ...feegaHeaders(FeegaServer.Proxy) });
      reply.pipe(res);
      return;
    }
    const chunks: Buffer[] = [];
    reply.on('data', (c: Buffer) => chunks.push(c));
    reply.on('end', async () => {
      const policy = remote ? reply.headers['content-security-policy'] : undefined;
      const headers = { ...Object.fromEntries(Object.entries(replyHeaders).filter(([k]) => !DROPPED.includes(k) && !REWRITTEN_PAGE_VALIDATORS.includes(k))), 'cache-control': 'no-store', ...(policy && { 'content-security-policy': visitorPolicy(String(policy)) }), ...feegaHeaders(FeegaServer.Proxy) };
      const page = Buffer.concat(chunks).toString('utf8').replace(NOSCRIPT, '');
      const stamped = linksInPreview(pageInProxy(await stamp(page).catch(() => page), externals), origins);
      res.writeHead(reply.statusCode ?? 200, headers).end(options.bridge === PageBridge.Present ? stamped : withBridge(stamped));
    });
  });
  upstream.on('error', () => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (isPageLoad(req.headers)) {
      reloadWhenUp(res);
      return;
    }
    res.writeHead(502, feegaHeaders(FeegaServer.Proxy)).end();
  });
  req.pipe(upstream);
}

async function holdForSignIn(req: IncomingMessage, res: ServerResponse, replyHeaders: OutgoingHttpHeaders, away: string, origins: Origins, carried: Carried[], gate: ReturnGate) {
  const back = backPath(headerValue(req.headers.referer) ?? undefined, origins.preview);
  const oauth = oauthStart(away, origins);
  const start = oauth ? await browserStart(req, origins) : { url: away, posted: false };
  const when = oauth && start.posted ? BrowserOpen.Now : BrowserOpen.OnClick;
  const sameHost = 'A sign-in saved for localhost also works for 127.0.0.1.';
  const lead = !oauth
    ? 'This preview stays here. Open that page in your browser when you want it.'
    : when === BrowserOpen.Now
      ? `Your browser is opening on the sign-in page. Choose the provider there. This preview stays here and signs in when that finishes. ${sameHost}`
      : `This preview stays here. Open the sign-in page to continue in your browser. ${sameHost}`;
  if (oauth) {
    gate.next = null;
    gate.hostname = new URL(start.url).hostname;
    gate.before = await remembered(gate.hostname);
    adopt(carried, JSON.parse(gate.before) as CarriedCookie[]);
    gate.browsers.clear();
    watchBrowser(carried, gate);
  }
  const opened = oauth ? browserPageOf(start.url, origins) : start.url;
  if (!res.headersSent) {
    res.writeHead(200, pageHeaders(replyHeaders)).end(signInPage(opened, back, lead, when));
  }
}

const LINK_ATTRIBUTES = ['action', 'formaction', 'href'];
const LINK_ATTR_GROUP = LINK_ATTRIBUTES.join('|');
const LOOPBACK_HOSTS = ['localhost', '127\\.0\\.0\\.1', '\\[::1\\]'].join('|');
const LINK_PATTERNS = new Map<string, RegExp>();

function linkPattern(port: string): RegExp {
  const known = LINK_PATTERNS.get(port);
  if (known) {
    return known;
  }
  const pattern = new RegExp(`\\b(${LINK_ATTR_GROUP})=(["'])https?://(?:${LOOPBACK_HOSTS}):${port}(?=[/"'?#])`, 'g');
  LINK_PATTERNS.set(port, pattern);
  return pattern;
}

function linksInPreview(page: string, origins: Origins): string {
  const port = origins.app.port || (origins.app.protocol === 'https:' ? '443' : '80');

  return page.replace(linkPattern(port), (_match, attribute: string, quote: string) => `${attribute}=${quote}${origins.preview}`);
}

const unstamped: Stamp = async (html) => html;

export async function devProxy(targetUrl: string, bridgeDir: string, stamp: Stamp = unstamped, options: ProxyOptions = {}): Promise<{ url: string; jar: CookieJar; onLogin: (listener: LoginListener) => void; close: () => void }> {
  const target = new URL(await reachableLoopback(targetUrl));
  const jar = new CookieJar();
  const carried: Carried[] = [];
  const gate: ReturnGate = { path: '', next: null, hostname: null, before: null, closed: false, browsers: new Map() };
  const logins: LoginListener[] = [];
  const origins: Origins = { app: target, preview: '' };
  const ownPort = () => Number(new URL(origins.preview).port);
  const server = createServer(async (req, res) => {
    if (rejectsRequest({ method: req.method, upgrade: false, headers: req.headers }, ownPort())) {
      res.writeHead(HTTP_FORBIDDEN, feegaHeaders(FeegaServer.Proxy)).end();
      return;
    }
    const bridgeFile = bridgeFileOf(req.url);
    if (bridgeFile) {
      serveBridge(bridgeDir, bridgeFile, req, res);
      return;
    }
    const feegaPath = new URL(req.url ?? '/', 'http://base');
    if (feegaPath.pathname === BROWSER_PAGE_PATH) {
      pruneBrowsers(gate);
      const id = randomUUID();
      gate.browsers.set(id, { cookie: req.headers.cookie ?? '', born: Date.now() });
      const nonce = randomBytes(NONCE_BYTES).toString('base64');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': browserPolicy(nonce), 'referrer-policy': 'no-referrer', ...feegaHeaders(FeegaServer.Proxy) }).end(browserPage(feegaPath.searchParams.get('start') ?? '/', `${BROWSER_COOKIES_PATH}?page=${id}`, nonce));
      return;
    }
    if (feegaPath.pathname === BROWSER_COOKIES_PATH) {
      const signedIn = tookBrowserSession(carried, gate, feegaPath.searchParams.get('page') ?? '', req.headers.cookie ?? '');
      res.writeHead(signedIn ? 200 : 204, { 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) }).end();
      return;
    }
    if (feegaPath.pathname === HOLD_PATH) {
      await heldPages.wait(Number(feegaPath.searchParams.get('turn')));
      res.writeHead(204, { 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) }).end();
      return;
    }
    if (feegaPath.pathname === OAUTH_WAIT_PATH) {
      await pullSession(carried, gate);
      res.writeHead(gate.next ? 200 : 204, { 'content-type': 'text/plain', 'cache-control': 'no-store', ...feegaHeaders(FeegaServer.Proxy) }).end(gate.next ?? '');
      return;
    }
    if (options.folder && (await answerFolder(options.folder, req, res, withBridge))) {
      return;
    }
    forward(origins, jar, carried, gate, logins, stamp, options, req, res);
  });

  server.on('upgrade', (req, socket, head) => {
    if (rejectsRequest({ method: req.method, upgrade: true, headers: req.headers }, ownPort())) {
      socket.end(`HTTP/1.1 ${HTTP_FORBIDDEN} Forbidden\r\nconnection: close\r\n\r\n`);
      return;
    }
    const upstream = dial(target, () => {
      const remote = remoteVisitor(req.headers);
      const headers = withoutLane(req.headers);
      const cookie = remote ? undefined : jar.header(typeof headers.cookie === 'string' ? headers.cookie : undefined, new URL(req.url ?? '/', target).pathname);
      const sent = cookie ? { ...headers, cookie } : headers;
      const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`, ...Object.entries(sent).map(([k, v]) => `${k}: ${k === 'host' ? target.host : v}`)];
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  await listenOn(server, options.stable && originPorts ? await originPorts.portFor(options.stable) : null);
  const { port } = server.address() as { port: number };
  origins.preview = `http://${HOST}:${port}`;
  return { url: `${origins.preview}/`, jar, onLogin: (listener) => void logins.push(listener), close: () => ((gate.closed = true), gate.browsers.clear(), server.closeAllConnections(), server.close()) };
}
