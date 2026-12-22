import { describe, expect, it } from 'vitest';
import { FileCache } from './file-cache';

const ok = { ok: true as const, path: 'a.png', shape: 'picture' as never, mime: 'image/png', data: 'AA', line: 1 };
const no = { ok: false as const, path: 'a.png', reason: 'gone' };

describe('files already fetched', () => {
  it('asks the computer once for a file shown twice', async () => {
    let asked = 0;
    const cache = new FileCache();
    const load = async () => (asked++, ok);

    await Promise.all([cache.get('c1', 'a.png', load), cache.get('c1', 'a.png', load)]);
    await cache.get('c1', 'a.png', load);

    expect(asked).toBe(1);
  });

  it('keeps a file of one chat apart from the same name in another chat', async () => {
    let asked = 0;
    const cache = new FileCache();
    const load = async () => (asked++, ok);

    await cache.get('c1', 'a.png', load);
    await cache.get('c2', 'a.png', load);

    expect(asked).toBe(2);
  });

  it('asks again after a refusal, because the file may exist later', async () => {
    let asked = 0;
    const cache = new FileCache();
    const load = async () => (asked++, no);

    await cache.get('c1', 'a.png', load);
    await cache.get('c1', 'a.png', load);

    expect(asked).toBe(2);
  });

  it('asks again after the connection failed', async () => {
    const cache = new FileCache();
    await expect(cache.get('c1', 'a.png', async () => Promise.reject(new Error('lost')))).rejects.toThrow('lost');

    expect(await cache.get('c1', 'a.png', async () => ok)).toEqual(ok);
  });
});
