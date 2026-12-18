import { externalTarget, refusedOf } from '../host/external-origins';
import type { ExternalOrigin } from '../host/external-pages';
import { ExampleKind, type PageRow } from './pages';

export const EXTERNAL_PREFIX = '/@';

const EXTERNAL_ROUTE = /^\/@([^/?#]+)([/?#].*)?$/;
const HOME = '/';

let known: ExternalOrigin[] = [];

export const setExternalOrigins = (origins: ExternalOrigin[]) => {
  known = origins;
};

let hosted = new Set<string>();

export const setHostedHosts = (hosts: string[]) => {
  hosted = new Set(hosts);
};

export type ExternalRoute = { id: string; path: string };

export function splitExternal(route: string): ExternalRoute | null {
  const found = route.match(EXTERNAL_ROUTE);

  return found ? { id: found[1], path: found[2]?.startsWith('/') ? found[2] : `${HOME}${found[2] ?? ''}` } : null;
}

export const externalIdOf = (route: string): string | null => splitExternal(route)?.id ?? null;

export const isExternal = (route: string): boolean => externalIdOf(route) !== null;

export function externalUrlOf(route: string): string | null {
  const split = splitExternal(route);
  const origin = split ? known.find((one) => one.id === split.id) : undefined;

  return split && origin ? `${origin.proxy}${split.path}` : null;
}

export function routeFromFrame(frameOrigin: string, path: string): string {
  const origin = known.find((one) => one.proxy === frameOrigin);

  return origin ? `${EXTERNAL_PREFIX}${origin.id}${path}` : path;
}

export const crossOrigin = (a: string, b: string): boolean => externalIdOf(a) !== externalIdOf(b);

export function externalRoute(url: string): string | null {
  const target = externalTarget(url);
  if (refusedOf(target)) {
    return null;
  }
  const { pathname, search } = new URL(target.url);

  return `${EXTERNAL_PREFIX}${target.id}${pathname}${search}`;
}

const ABSOLUTE = /^https?:\/\//;

export function hostedRoute(url: string): string | null {
  const route = ABSOLUTE.test(url) ? externalRoute(url) : null;
  const id = route && externalIdOf(route);

  return id && hosted.has(id) && known.some((one) => one.id === id) ? route : null;
}

export function externalLabel(route: string): string {
  const split = splitExternal(route);
  const origin = split ? known.find((one) => one.id === split.id) : undefined;
  if (!split) {
    return route;
  }

  return `${origin ? new URL(origin.origin).host : split.id}${split.path === HOME ? '' : split.path}`;
}

export function externalRows(urls: string[], origins: ExternalOrigin[]): PageRow[] {
  const ready = new Set(origins.map((one) => one.id));
  const routes = urls.flatMap((url) => externalRoute(url) ?? []).filter((route) => ready.has(externalIdOf(route)!));

  return [...new Set(routes)].map((route) => ({ route, dynamic: false, current: false, kind: ExampleKind.Found, examples: [], notFound: null }));
}

export const frameIsExternal = (frameOrigin: string): boolean => known.some((one) => one.proxy === frameOrigin);
