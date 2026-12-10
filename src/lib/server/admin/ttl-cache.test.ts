import { describe, expect, it, vi } from 'vitest';
import { memoizeSource, ttlCache } from './ttl-cache';

const TTL = 60_000;

describe('ttl cache', () => {
  it('serves the same value to a second caller within the ttl', async () => {
    const cache = ttlCache<number>(TTL, () => 0);
    const load = vi.fn().mockResolvedValue(7);

    await cache('k', load);

    expect(await cache('k', load)).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads again once the ttl has passed', async () => {
    let now = 0;
    const cache = ttlCache<number>(TTL, () => now);
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);

    await cache('k', load);
    now = TTL;

    expect(await cache('k', load)).toBe(2);
  });

  it('keeps one entry per key', async () => {
    const cache = ttlCache<string>(TTL, () => 0);

    await cache('a', async () => 'A');

    expect(await cache('b', async () => 'B')).toBe('B');
  });

  it('shares one load between concurrent callers', async () => {
    const cache = ttlCache<number>(TTL, () => 0);
    const load = vi.fn().mockResolvedValue(3);

    await Promise.all([cache('k', load), cache('k', load)]);

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failed load', async () => {
    const cache = ttlCache<number>(TTL, () => 0);

    await expect(cache('k', async () => Promise.reject(new Error('down')))).rejects.toThrow('down');

    expect(await cache('k', async () => 5)).toBe(5);
  });

  it('forgets the oldest entry past the size cap', async () => {
    const cache = ttlCache<number>(TTL, () => 0, 2);
    const load = vi.fn().mockResolvedValue(1);

    await cache('a', load);
    await cache('b', load);
    await cache('c', load);
    await cache('a', load);

    expect(load).toHaveBeenCalledTimes(4);
  });
});

describe('memoized source', () => {
  it('keeps one answer per method and arguments', async () => {
    const source = { one: vi.fn(async (n: number) => n * 2), two: vi.fn(async () => 'x') };
    const memo = memoizeSource(source, TTL, () => 0);

    await memo.one(1);
    await memo.one(1);
    await memo.one(2);
    await memo.two();
    await memo.two();

    expect(source.one).toHaveBeenCalledTimes(2);
    expect(source.two).toHaveBeenCalledTimes(1);
  });
});
