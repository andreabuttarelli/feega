const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const LOOPBACK_START = /^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i;
const WEB_PROTOCOLS = new Set(['http:', 'https:']);
const ID_UNSAFE = /[^a-z0-9.-]+/g;

export enum Refusal {
  NotAddress = 'Not a web address',
  NotWeb = 'Only http and https pages can be added'
}

export type ExternalTarget = { url: string; origin: string; id: string; path: string };

export type Refused = { url: string; reason: Refusal };

export const isLoopback = (hostname: string) => LOOPBACK.has(hostname);

const withScheme = (raw: string) => (SCHEME.test(raw) ? raw : `${LOOPBACK_START.test(raw) ? 'http' : 'https'}://${raw}`);

export function originKey(origin: string): string {
  const url = new URL(origin);
  const host = isLoopback(url.hostname) ? 'localhost' : url.hostname;

  return `${url.protocol}//${host}${url.port ? `:${url.port}` : ''}`;
}

function idOf(url: URL): string {
  const host = url.hostname.replace(ID_UNSAFE, '-').replace(/^-+|-+$/g, '');

  return url.port ? `${host}-${url.port}` : host;
}

export function externalTarget(raw: string): ExternalTarget | Refused {
  const typed = raw.trim();
  const url = URL.canParse(withScheme(typed)) ? new URL(withScheme(typed)) : null;
  if (!url) {
    return { url: raw, reason: Refusal.NotAddress };
  }
  if (!WEB_PROTOCOLS.has(url.protocol)) {
    return { url: raw, reason: Refusal.NotWeb };
  }

  return { url: url.toString(), origin: url.origin, id: idOf(url), path: `${url.pathname}${url.search}${url.hash}` };
}

export const refusedOf = (found: ExternalTarget | Refused): found is Refused => 'reason' in found;

export type ExternalOrigins = {
  set: (origin: string, proxy: string) => void;
  drop: (origin: string) => void;
  proxyOf: (origin: string) => string | null;
  realOf: (proxy: string) => string | null;
  entries: () => { origin: string; proxy: string }[];
};

export function externalOrigins(): ExternalOrigins {
  const byKey = new Map<string, { origin: string; proxy: string }>();

  return {
    set: (origin, proxy) => void byKey.set(originKey(origin), { origin, proxy }),
    drop: (origin) => void byKey.delete(originKey(origin)),
    proxyOf: (origin) => byKey.get(originKey(origin))?.proxy ?? null,
    realOf: (proxy) => [...byKey.values()].find((one) => one.proxy === proxy)?.origin ?? null,
    entries: () => [...byKey.values()]
  };
}

export const sharedOrigins = externalOrigins();

const variantsOf = (origin: string): string[] => {
  const url = new URL(origin);
  if (!isLoopback(url.hostname)) {
    return [origin];
  }
  const port = url.port ? `:${url.port}` : '';

  return [...LOOPBACK].map((host) => `${url.protocol}//${host}${port}`);
};

export function locationInProxy(value: string, origins: ExternalOrigins): string {
  const url = URL.canParse(value) ? new URL(value) : null;
  const proxy = url ? origins.proxyOf(url.origin) : null;

  return url && proxy ? `${proxy}${url.pathname}${url.search}${url.hash}` : value;
}

export function pageInProxy(html: string, origins: ExternalOrigins): string {
  return origins.entries().reduce((page, { origin, proxy }) => variantsOf(origin).reduce((out, variant) => out.split(variant).join(proxy), page), html);
}
