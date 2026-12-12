import { externalUrlOf } from './external-pages';

const prefixOf = (app: string) => new URL(app).pathname.replace(/\/$/, '');

export const pageUrlOf = (route: string, app: string): string => externalUrlOf(route) ?? new URL(prefixOf(app) + route, app).toString();

export function routeOf(path: string, app: string): string {
  const prefix = prefixOf(app);
  if (!prefix || (path !== prefix && !path.startsWith(`${prefix}/`))) {
    return path;
  }

  return path.slice(prefix.length) || '/';
}

export enum BrowserWhere {
  Local = 'local',
  Cloud = 'cloud'
}

export type BrowserSources = { where: BrowserWhere; route: string; app: string; client: string | null; link: string | null };

const PUBLIC_BASE: Record<BrowserWhere, (s: BrowserSources) => string> = {
  [BrowserWhere.Local]: (s) => s.app,
  [BrowserWhere.Cloud]: (s) => s.client ?? s.link ?? s.app
};

export const browserUrlOf = (sources: BrowserSources): string => pageUrlOf(sources.route, PUBLIC_BASE[sources.where](sources));
