import { AdminPage } from '$lib/admin/pages';
import type { StatsRange } from './stats-range';
import { ttlCache } from './ttl-cache';

export const PAGE_TTL_MS = 60_000;
export const REALTIME_TTL_MS = 10_000;

const RANGE_PARAMS = ['range', 'from', 'to'];

const TTL_BY_PAGE: Partial<Record<AdminPage, number>> = { [AdminPage.Realtime]: REALTIME_TTL_MS };

export const pageTtl = (page: AdminPage) => TTL_BY_PAGE[page] ?? PAGE_TTL_MS;

export function pageCacheKey(page: AdminPage, range: StatsRange, search: string) {
  const params = new URLSearchParams(search);
  const rest = [...params].filter(([name]) => !RANGE_PARAMS.includes(name)).sort(([a], [b]) => a.localeCompare(b));

  return [page, range.from, range.to, new URLSearchParams(rest).toString()].join('|');
}

export function pageCache(clock: () => number = Date.now) {
  const caches = new Map<AdminPage, ReturnType<typeof ttlCache>>();

  return <T>(page: AdminPage, range: StatsRange, search: string, load: () => Promise<T>): Promise<T> => {
    const cache = caches.get(page) ?? ttlCache<unknown>(pageTtl(page), clock);
    caches.set(page, cache);

    return cache(pageCacheKey(page, range, search), load) as Promise<T>;
  };
}
