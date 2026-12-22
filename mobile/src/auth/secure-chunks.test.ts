import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE, chunkedStorage, type KeyValue } from './secure-chunks';

const memory = (): KeyValue & { rows: Map<string, string> } => {
  const rows = new Map<string, string>();

  return { rows, get: async (key) => rows.get(key) ?? null, set: async (key, value) => void rows.set(key, value), remove: async (key) => void rows.delete(key) };
};

describe('chunkedStorage', () => {
  it('keeps a value larger than the secure store limit', async () => {
    const store = memory();
    const storage = chunkedStorage(store);
    const big = 'x'.repeat(CHUNK_SIZE * 2 + 10);

    await storage.setItem('session', big);

    expect(await storage.getItem('session')).toBe(big);
    expect([...store.rows.values()].every((value) => value.length <= CHUNK_SIZE)).toBe(true);
  });

  it('returns null for a key never written', async () => {
    expect(await chunkedStorage(memory()).getItem('nope')).toBeNull();
  });

  it('removes every chunk', async () => {
    const store = memory();
    const storage = chunkedStorage(store);
    await storage.setItem('session', 'y'.repeat(CHUNK_SIZE + 1));
    await storage.removeItem('session');

    expect(store.rows.size).toBe(0);
  });

  it('drops stale chunks when a shorter value replaces a longer one', async () => {
    const store = memory();
    const storage = chunkedStorage(store);
    await storage.setItem('session', 'y'.repeat(CHUNK_SIZE * 3));
    await storage.setItem('session', 'short');

    expect(await storage.getItem('session')).toBe('short');
    expect(store.rows.size).toBe(2);
  });
});
