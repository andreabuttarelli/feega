import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceCache } from './source-cache';

function rig(maxBytes?: number) {
  const dir = mkdtempSync(join(tmpdir(), 'source-cache-'));
  let reads = 0;
  const cache = sourceCache({ maxBytes, readText: async (path) => (reads += 1, (await import('node:fs/promises')).readFile(path, 'utf8')) });
  const file = (name: string, text: string) => (writeFileSync(join(dir, name), text), join(dir, name));

  return { cache, file, reads: () => reads };
}

describe('sourceCache', () => {
  it('reads no file when nothing changed', async () => {
    const { cache, file, reads } = rig();
    const a = file('a.txt', 'one');
    const b = file('b.txt', 'two');

    await Promise.all([cache.read(a), cache.read(b)]);
    await Promise.all([cache.read(a), cache.read(b)]);

    expect(reads()).toBe(2);
  });

  it('reads one file when one changed', async () => {
    const { cache, file, reads } = rig();
    const a = file('a.txt', 'one');
    const b = file('b.txt', 'two');
    await Promise.all([cache.read(a), cache.read(b)]);

    file('a.txt', 'three');
    const text = await cache.read(a);
    await cache.read(b);

    expect(text).toBe('three');
    expect(reads()).toBe(3);
  });

  it('moves its version only when a file changed', async () => {
    const { cache, file } = rig();
    const a = file('a.txt', 'one');
    await cache.read(a);
    const before = cache.version();

    await cache.read(a);
    expect(cache.version()).toBe(before);

    file('a.txt', 'two!');
    await cache.read(a);
    expect(cache.version()).toBeGreaterThan(before);
  });

  it('stays within its byte bound', async () => {
    const { cache, file, reads } = rig(10);
    const a = file('a.txt', '123456');
    const b = file('b.txt', '123456');

    await cache.read(a);
    await cache.read(b);
    await cache.read(a);

    expect(reads()).toBe(3);
  });
});
