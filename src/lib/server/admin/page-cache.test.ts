import { describe, expect, it, vi } from 'vitest';
import { AdminPage } from '$lib/admin/pages';
import { PAGE_TTL_MS, REALTIME_TTL_MS, pageCache, pageCacheKey, pageTtl } from './page-cache';

const RANGE = { preset: '30d', from: '2026-11-06', to: '2026-12-05' } as const;

describe('page cache key', () => {
  it('differs by page', () => {
    expect(pageCacheKey(AdminPage.Growth, RANGE, '')).not.toBe(pageCacheKey(AdminPage.Geography, RANGE, ''));
  });

  it('differs by range dates, not by the preset name', () => {
    const shorter = { preset: '7d', from: '2026-11-29', to: '2026-12-05' } as const;

    expect(pageCacheKey(AdminPage.Growth, RANGE, '')).not.toBe(pageCacheKey(AdminPage.Growth, shorter, ''));
    expect(pageCacheKey(AdminPage.Growth, RANGE, 'range=30d')).toBe(pageCacheKey(AdminPage.Growth, { ...RANGE, preset: 'custom' }, 'range=custom&from=2026-11-06&to=2026-12-05'));
  });

  it('keeps the other filters of the query, in any order', () => {
    expect(pageCacheKey(AdminPage.Traffic, RANGE, '?sites=a,b&range=30d')).toBe(pageCacheKey(AdminPage.Traffic, RANGE, '?range=7d&sites=a,b'));
    expect(pageCacheKey(AdminPage.Traffic, RANGE, '?sites=a')).not.toBe(pageCacheKey(AdminPage.Traffic, RANGE, '?sites=b'));
  });
});

describe('page ttl', () => {
  it('is short for realtime and a minute for the rest', () => {
    expect(pageTtl(AdminPage.Realtime)).toBe(REALTIME_TTL_MS);
    expect(pageTtl(AdminPage.Growth)).toBe(PAGE_TTL_MS);
    expect(REALTIME_TTL_MS).toBeLessThan(PAGE_TTL_MS);
  });
});

describe('cached page', () => {
  it('loads once for the same page and range, again for another range', async () => {
    const load = vi.fn(async () => ({ ok: true }));
    const cached = pageCache(() => 0);

    await cached(AdminPage.Growth, RANGE, '', load);
    await cached(AdminPage.Growth, RANGE, '', load);
    await cached(AdminPage.Growth, { ...RANGE, from: '2026-11-07' }, '', load);

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('forgets realtime after its short ttl while a normal page is still kept', async () => {
    const load = vi.fn(async () => ({ ok: true }));
    let time = 0;
    const cached = pageCache(() => time);

    await cached(AdminPage.Realtime, RANGE, '', load);
    await cached(AdminPage.Overview, RANGE, '', load);
    time = REALTIME_TTL_MS;
    await cached(AdminPage.Realtime, RANGE, '', load);
    await cached(AdminPage.Overview, RANGE, '', load);

    expect(load).toHaveBeenCalledTimes(3);
  });
});
