import { sidOfHost } from '../../packages/share-protocol/src/sid';
import { ASK_PATH } from '../../packages/share-protocol/src/ask';
import { ADMIN_PATH } from '../../packages/share-protocol/src/admin';
import { BOARD_PATH } from '../../packages/share-protocol/src/board-room';
import { AUTH_PATH, CLOSE_PATH, HOST_PATH, HOST_VISIT_COOKIE, VISIT_COOKIE, VISITOR_HEADER } from '../../packages/share-protocol/src/visitor';

export enum Route {
  Host = 'host',
  Visitor = 'visitor',
  Auth = 'auth',
  Ask = 'ask',
  Close = 'close',
  Admin = 'admin',
  Board = 'board',
  None = 'none'
}

export type Routed = { kind: Route.Host } | { kind: Route.Visitor; sid: string } | { kind: Route.Auth; sid: string } | { kind: Route.Ask } | { kind: Route.Close } | { kind: Route.Admin } | { kind: Route.Board } | { kind: Route.None };

const INTERNAL_PREFIX = 'x-feega-';
const EDGE_PREFIX = 'cf-';
const VISITOR_ADDRESS = new Set(['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded']);
const LOCAL_PATH = /^\/(?![/\\])[^\u0000-\u001f\u007f]*$/;

export function routeOf(url: URL, visitorBase: string): Routed {
  const sid = sidOfHost(url.host, visitorBase);
  if (sid) {
    return url.pathname === AUTH_PATH ? { kind: Route.Auth, sid } : { kind: Route.Visitor, sid };
  }
  const hostRoutes: Record<string, Routed> = { [HOST_PATH]: { kind: Route.Host }, [ASK_PATH]: { kind: Route.Ask }, [CLOSE_PATH]: { kind: Route.Close }, [ADMIN_PATH]: { kind: Route.Admin }, [BOARD_PATH]: { kind: Route.Board } };
  return hostRoutes[url.pathname] ?? { kind: Route.None };
}

export function fromOwnPage(origin: string | null, host: string): boolean {
  if (origin === null) {
    return true;
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const safeNext = (next: string | null) => (next && LOCAL_PATH.test(next) ? next : '/');

const cookieNameFor = (protocol: string) => (protocol === 'https:' ? HOST_VISIT_COOKIE : VISIT_COOKIE);

export const visitCookie = (token: string, maxAgeSeconds: number, protocol: string) => {
  const https = protocol === 'https:';
  const name = cookieNameFor(protocol);
  const secure = https ? ' Secure;' : '';
  return `${name}=${token}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly;${secure} SameSite=Lax`;
};

const cookiePairs = (header: string) => header.split(/[;,]/).map((pair) => pair.trim());

export function cookieOf(header: string | null, name: string): string | null {
  const prefix = `${name}=`;
  const pair = cookiePairs(header ?? '').find((p) => p.startsWith(prefix));
  return pair ? pair.slice(prefix.length) : null;
}

export function visitTokenOf(header: string | null, protocol: string): string | null {
  return cookieOf(header, HOST_VISIT_COOKIE) ?? cookieOf(header, cookieNameFor(protocol));
}

const VISIT_COOKIES = [VISIT_COOKIE, HOST_VISIT_COOKIE].map((name) => `${name}=`);

const withoutVisitCookie = (header: string) => cookiePairs(header).filter((pair) => pair !== '' && !VISIT_COOKIES.some((prefix) => pair.startsWith(prefix))).join('; ');

export function forwardHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, name) => {
    if (name.startsWith(EDGE_PREFIX) || name.startsWith(INTERNAL_PREFIX) || name === VISITOR_HEADER || VISITOR_ADDRESS.has(name)) {
      return;
    }
    const kept = name === 'cookie' ? withoutVisitCookie(value) : value;
    if (kept !== '') {
      out[name] = kept;
    }
  });
  return out;
}

export const loginUrl = (webOrigin: string, sid: string, path: string) => `${webOrigin}/s/${sid}?next=${encodeURIComponent(path)}`;

export const snapshotUrl = (webOrigin: string, sid: string) => `${webOrigin}/s/${sid}`;

export const offlineUrl = (webOrigin: string, sid: string) => `${snapshotUrl(webOrigin, sid)}?offline=1`;

export const isUpgrade = (request: Request) => request.headers.get('upgrade')?.toLowerCase() === 'websocket';

export const isPageVisit = (headers: Headers) => (headers.get('accept') ?? '').includes('text/html');
