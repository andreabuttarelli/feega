import { readBodyLimited } from '../../packages/limited-body/src';
import { AGENT_RULES, isAskKind, levelAllows } from '../../packages/share-protocol/src/ask';
import { VISITOR_HEADER, encodeVisitor, isVisitorRole } from '../../packages/share-protocol/src/visitor';
import { Audience, audienceOk, signToken, verifyToken, type Claims } from '../../packages/share-protocol/src/token';
import type { VisitorInfo, VisitorRole } from '../../packages/share-protocol/src/frame';
import { P2pPath } from '../../packages/share-protocol/src/p2p';
import { boardClaims } from './board-room';
import { ADMIN_HEADER, AGENT_HEADER, ASK_HEADER, EXP_HEADER, HOST_SUB_HEADER, CAP_HEADER, INTENT_HEADER, PEOPLE_HEADER, PERM_HEADER, Intent, SID_HEADER, VISITOR_EXP_HEADER, WAIT_HEADER, WAIT_REPLY_HEADER, keysOf, signingKeyOf, type Env } from './env';
import { MAX_ASK_BYTES, MAX_PICTURE_BYTES, OPENING_ASK_PATH, OPENING_HEADERS, OPENING_PATH, OPENING_PICTURE_PATH, OPENING_TTL_S, freshNonce, isPanelPath, lacksPiece, openingHtml, panelAsset } from './opening';
import { LOADER_JS, WORKER_JS } from './generated/visitor-assets';
import { BOARD_PROTOCOL } from '../../packages/share-protocol/src/board-room';
import { commandOf } from '../../packages/share-protocol/src/admin';
import { Route, fromOwnPage, isUpgrade, loginUrl, routeOf, safeNext, visitCookie, visitTokenOf } from './routing';

export { BoardRoom } from './board-room';
export { Session } from './session';

const MS = 1000;
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_METHOD_NOT_ALLOWED = 405;
const HTTP_TOO_LARGE = 413;
const HTTP_UPGRADE_REQUIRED = 426;
const HTTP_FOUND = 302;
const FALLBACK_NAME = 'Guest';
const AGENT_NAME = 'Claude';
const INTERNAL_PREFIX = 'x-feega-';
const BEARER = /^Bearer /;

const bearerOf = (request: Request) => (request.headers.get('authorization') ?? '').replace(BEARER, '');

const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

const stubOf = (env: Env, sid: string) => env.SESSION.get(env.SESSION.idFromName(sid));

function internalRequest(request: Request, set: Record<string, string>): Request {
  const headers = new Headers(request.headers);
  [...headers.keys()].filter((name) => name.startsWith(INTERNAL_PREFIX)).forEach((name) => headers.delete(name));
  Object.entries(set).forEach(([name, value]) => headers.set(name, value));
  return new Request(request, { headers });
}

async function host(request: Request, env: Env): Promise<Response> {
  if (!isUpgrade(request)) {
    return text(HTTP_UPGRADE_REQUIRED, 'websocket required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token. Update Feega if this keeps happening');
  }
  if (verified.claims.role !== 'host' || !audienceOk(verified.claims, Audience.Host)) {
    return text(HTTP_FORBIDDEN, 'host token required');
  }
  const { sid, exp, sx, sub, perm, cap, people } = verified.claims;
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Host, [EXP_HEADER]: String((sx ?? exp) * MS), [HOST_SUB_HEADER]: sub, [PERM_HEADER]: perm ? '1' : '0', [CAP_HEADER]: cap ? String(cap) : '', [PEOPLE_HEADER]: people ? String(people) : '' }));
}

async function ask(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  const kind = new URL(request.url).searchParams.get('kind');
  const { role, ask: signed, sid, lvl, sub, name } = verified.claims;
  if (role !== 'agent' || !audienceOk(verified.claims, Audience.Agent) || !isAskKind(kind) || signed !== kind) {
    return text(HTTP_FORBIDDEN, 'agent token for this question required');
  }
  if (lvl !== undefined && !levelAllows(lvl, AGENT_RULES[kind].level)) {
    return text(HTTP_FORBIDDEN, 'this token is not allowed to ask this question');
  }
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Ask, [ASK_HEADER]: kind, [AGENT_HEADER]: JSON.stringify({ userId: sub, name: name ?? AGENT_NAME }) }));
}

async function close(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  if (verified.claims.role !== 'host' || !audienceOk(verified.claims, Audience.Host)) {
    return text(HTTP_FORBIDDEN, 'host token required');
  }
  return stubOf(env, verified.claims.sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Close }));
}

async function admin(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const verified = await verifyToken(bearerOf(request), keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  if (verified.claims.role !== 'host' || !audienceOk(verified.claims, Audience.Admin)) {
    return text(HTTP_FORBIDDEN, 'admin token required');
  }
  const command = commandOf(await request.clone().json().catch(() => null));
  if (!command) {
    return text(HTTP_BAD_REQUEST, 'unknown command');
  }
  return stubOf(env, verified.claims.sid).fetch(internalRequest(request, { [INTENT_HEADER]: Intent.Admin, [ADMIN_HEADER]: JSON.stringify(command) }));
}

async function board(request: Request, env: Env): Promise<Response> {
  if (!isUpgrade(request)) {
    return text(HTTP_UPGRADE_REQUIRED, 'websocket required');
  }
  if (request.headers.get('origin') !== env.WEB_ORIGIN) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }
  const [protocol, token = ''] = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((part) => part.trim());
  const claims = protocol === BOARD_PROTOCOL ? await boardClaims(token, env) : null;
  if (!claims) {
    return text(HTTP_UNAUTHORIZED, 'invalid ticket');
  }

  return env.BOARD.get(env.BOARD.idFromName(claims.sid)).fetch(request);
}

async function auth(url: URL, sid: string, env: Env): Promise<Response> {
  const token = url.searchParams.get('token') ?? '';
  const verified = await verifyToken(token, keysOf(env));
  if (!verified.ok) {
    return text(HTTP_UNAUTHORIZED, 'invalid token');
  }
  const { claims } = verified;
  if (claims.sid !== sid || !isVisitorRole(claims.role) || !audienceOk(claims, Audience.Auth)) {
    return text(HTTP_FORBIDDEN, 'token is not for this session');
  }
  const ends = claims.aud === Audience.Auth ? (claims.sx ?? claims.exp) : claims.exp;
  const cookieToken = claims.aud === Audience.Auth ? await signToken({ ...claims, aud: Audience.Visitor, exp: ends, sx: undefined }, signingKeyOf(env)) : token;
  const maxAge = ends - Math.floor(Date.now() / MS);
  const headers = { location: safeNext(url.searchParams.get('next')), 'set-cookie': visitCookie(cookieToken, maxAge, url.protocol) };
  return new Response(null, { status: HTTP_FOUND, headers });
}

async function visitorOf(request: Request, sid: string, env: Env): Promise<Claims | null> {
  const token = visitTokenOf(request.headers.get('cookie'), new URL(request.url).protocol);
  const verified = token ? await verifyToken(token, keysOf(env)) : null;
  return verified?.ok && verified.claims.sid === sid && isVisitorRole(verified.claims.role) && audienceOk(verified.claims, Audience.Visitor) ? verified.claims : null;
}

const SCRIPTS: Record<string, { source: string; scope?: string }> = { [P2pPath.Loader]: { source: LOADER_JS }, [P2pPath.Worker]: { source: WORKER_JS, scope: '/' } };
const LOADER_TAG = `<script src="${P2pPath.Loader}"></script>`;
const HTML_TYPE = /^text\/html/i;

async function script(request: Request, sid: string, env: Env): Promise<Response> {
  if (!(await visitorOf(request, sid, env))) {
    return text(HTTP_UNAUTHORIZED, 'sign in required');
  }
  const { source, scope } = SCRIPTS[new URL(request.url).pathname];
  const headers = new Headers({ 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' });
  scope && headers.set('service-worker-allowed', scope);

  return new Response(source, { headers });
}

const withLoader = (response: Response): Response =>
  response.status === HTTP_OK && HTML_TYPE.test(response.headers.get('content-type') ?? '') ? new HTMLRewriter().on('head', { element: (head) => void head.prepend(LOADER_TAG, { html: true }) }).transform(response) : response;

const P2P_INTENTS: Record<string, Intent> = { [P2pPath.Config]: Intent.PeerConfig, [P2pPath.Offer]: Intent.PeerOffer, [P2pPath.Report]: Intent.PeerReport };
const P2P_METHODS: Record<string, string> = { [P2pPath.Config]: 'GET', [P2pPath.Offer]: 'POST', [P2pPath.Report]: 'POST' };

const fromOwnOrigin = (request: Request) => {
  const origin = request.headers.get('origin');
  return Boolean(origin) && fromOwnPage(origin, new URL(request.url).host);
};

async function peer(request: Request, sid: string, env: Env): Promise<Response> {
  const path = new URL(request.url).pathname;
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    return text(HTTP_UNAUTHORIZED, 'sign in required');
  }
  if (request.method !== P2P_METHODS[path]) {
    return text(HTTP_METHOD_NOT_ALLOWED, `${P2P_METHODS[path].toLowerCase()} required`);
  }
  if (request.method === 'POST' && !fromOwnOrigin(request)) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }
  const info: VisitorInfo = { userId: claims.sub, name: claims.name ?? FALLBACK_NAME, role: claims.role as VisitorRole, avatar: claims.avatar, guest: claims.guest, device: claims.device };
  return stubOf(env, sid).fetch(internalRequest(request, { [INTENT_HEADER]: P2P_INTENTS[path], [SID_HEADER]: sid, [VISITOR_HEADER]: encodeVisitor(info), [VISITOR_EXP_HEADER]: String(claims.exp * MS) }));
}

async function opening(request: Request, sid: string, env: Env): Promise<Response> {
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    return text(HTTP_UNAUTHORIZED, 'sign in required');
  }
  if (!claims.wait) {
    return text(HTTP_FORBIDDEN, 'opening status is not enabled');
  }
  if (request.method !== 'GET') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'get required');
  }

  const token = await signToken({ sid, role: claims.role, sub: claims.sub, org: claims.org, aud: Audience.Opening, exp: Math.floor(Date.now() / MS) + OPENING_TTL_S }, signingKeyOf(env));
  const upstream = await fetch(`${env.WEB_ORIGIN}/api/cloud/opening`, { headers: { authorization: `Bearer ${token}` } });
  const body = await upstream.text();

  return new Response(body, { status: upstream.status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

async function openingAsk(request: Request, sid: string, env: Env): Promise<Response> {
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    return text(HTTP_UNAUTHORIZED, 'sign in required');
  }
  if (!claims.wait) {
    return text(HTTP_FORBIDDEN, 'opening ask is not enabled');
  }
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }

  const body = await readBodyLimited(request, MAX_ASK_BYTES);
  if (body === null) {
    return text(HTTP_TOO_LARGE, 'request too large');
  }

  const token = await signToken({ sid, role: claims.role, sub: claims.sub, org: claims.org, aud: Audience.Opening, exp: Math.floor(Date.now() / MS) + OPENING_TTL_S }, signingKeyOf(env));
  const upstream = await fetch(`${env.WEB_ORIGIN}/api/cloud/ask`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body
  });
  const headers = new Headers({ 'cache-control': 'no-store' });
  const type = upstream.headers.get('content-type');
  if (type) {
    headers.set('content-type', type);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}

async function openingPicture(request: Request, sid: string, env: Env): Promise<Response> {
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    return text(HTTP_UNAUTHORIZED, 'sign in required');
  }
  if (!claims.wait) {
    return text(HTTP_FORBIDDEN, 'opening pictures are not enabled');
  }
  if (request.method !== 'POST') {
    return text(HTTP_METHOD_NOT_ALLOWED, 'post required');
  }
  const url = new URL(request.url);
  if (request.headers.get('origin') !== url.origin) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }
  const body = await readBodyLimited(request, MAX_PICTURE_BYTES);
  if (body === null) {
    return text(HTTP_TOO_LARGE, 'request too large');
  }

  const token = await signToken({ sid, role: claims.role, sub: claims.sub, org: claims.org, aud: Audience.Opening, exp: Math.floor(Date.now() / MS) + OPENING_TTL_S }, signingKeyOf(env));
  const upstream = await fetch(`${env.WEB_ORIGIN}/api/cloud/pictures`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': request.headers.get('content-type') ?? 'application/octet-stream' },
    body
  });
  const headers = new Headers({ 'cache-control': 'no-store' });
  const type = upstream.headers.get('content-type');
  if (type) {
    headers.set('content-type', type);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}

async function servePanel(request: Request, path: string, env: Env): Promise<Response> {
  if (path === '/') {
    return new Response(openingHtml(freshNonce()), { status: HTTP_OK, headers: OPENING_HEADERS });
  }

  const asset = panelAsset(path);
  if (!asset || !env.ASSETS) {
    return text(HTTP_NOT_FOUND, 'not found');
  }

  const found = await env.ASSETS.fetch(new Request(new URL(path, request.url)));
  if (!found.ok) {
    return text(HTTP_NOT_FOUND, 'not found');
  }

  return new Response(found.body, { status: HTTP_OK, headers: { 'content-type': asset.type, 'cache-control': asset.cache } });
}

async function visitor(request: Request, sid: string, env: Env): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path === OPENING_PATH) {
    return opening(request, sid, env);
  }
  if (path === OPENING_ASK_PATH) {
    return openingAsk(request, sid, env);
  }
  if (path === OPENING_PICTURE_PATH) {
    return openingPicture(request, sid, env);
  }
  if (path in SCRIPTS) {
    return script(request, sid, env);
  }
  if (path in P2P_METHODS) {
    return peer(request, sid, env);
  }
  const claims = await visitorOf(request, sid, env);
  if (!claims) {
    const url = new URL(request.url);
    return isUpgrade(request) ? text(HTTP_UNAUTHORIZED, 'sign in required') : Response.redirect(loginUrl(env.WEB_ORIGIN, sid, url.pathname + url.search), HTTP_FOUND);
  }
  if (isUpgrade(request) && !fromOwnPage(request.headers.get('origin'), new URL(request.url).host)) {
    return text(HTTP_FORBIDDEN, 'foreign origin');
  }
  const waitPanel = Boolean(claims.wait) && !isUpgrade(request) && request.method === 'GET' && isPanelPath(path);
  const info: VisitorInfo = { userId: claims.sub, name: claims.name ?? FALLBACK_NAME, role: claims.role as VisitorRole, avatar: claims.avatar, guest: claims.guest, device: claims.device };
  const headers: Record<string, string> = { [INTENT_HEADER]: Intent.Visitor, [SID_HEADER]: sid, [VISITOR_HEADER]: encodeVisitor(info), ...(waitPanel && { [WAIT_HEADER]: '1' }) };
  const served = await stubOf(env, sid).fetch(internalRequest(request, headers));
  if (waitPanel && (served.headers.get(WAIT_REPLY_HEADER) === '1' || lacksPiece(path, served.status))) {
    return servePanel(request, path, env);
  }

  return isUpgrade(request) ? served : withLoader(served);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const route = routeOf(url, env.VISITOR_BASE);
    if (route.kind === Route.Host) {
      return host(request, env);
    }
    if (route.kind === Route.Ask) {
      return ask(request, env);
    }
    if (route.kind === Route.Close) {
      return close(request, env);
    }
    if (route.kind === Route.Admin) {
      return admin(request, env);
    }
    if (route.kind === Route.Board) {
      return board(request, env);
    }
    if (route.kind === Route.Auth) {
      return auth(url, route.sid, env);
    }
    if (route.kind === Route.Visitor) {
      return visitor(request, route.sid, env);
    }
    return text(HTTP_NOT_FOUND, 'not found');
  }
} satisfies ExportedHandler<Env>;
