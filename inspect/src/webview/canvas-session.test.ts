import { describe, expect, it } from 'vitest';
import type { StoredSnap } from './canvas-snaps';
import { SNAP_MAX_BYTES, SNAP_MAX_ENTRIES, SnapLru, sessionSnaps } from './canvas-session';

const snap = (size: number, target = '/', branches: string[] = []): StoredSnap => ({
  url: 'x'.repeat(size),
  height: 900,
  capped: false,
  target,
  ...(branches.length > 0
    ? {
        branches: branches.map((url, index) => ({
          id: `b-${index}`,
          parent: null,
          label: `branch-${index}`,
          kind: 'state',
          src: null,
          step: null,
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          url,
          height: 100,
          capped: false
        }))
      }
    : {})
});

describe('SnapLru', () => {
  it('evicts the oldest entry when exceeding maxEntries', () => {
    const cache = new SnapLru(2, 1024);

    cache.set('a', snap(10));
    cache.set('b', snap(10));
    cache.set('c', snap(10));

    expect([...cache.keys()]).toEqual(['b', 'c']);
    expect(cache.has('a')).toBe(false);
  });

  it('refreshes recency on get before evicting', () => {
    const cache = new SnapLru(2, 1024);

    cache.set('a', snap(10));
    cache.set('b', snap(10));
    expect(cache.get('a')?.url.length).toBe(10);

    cache.set('c', snap(10));

    expect([...cache.keys()]).toEqual(['a', 'c']);
    expect(cache.has('b')).toBe(false);
  });

  it('refreshes recency and updates byte count when overwriting a key', () => {
    const cache = new SnapLru(2, 100);

    cache.set('a', snap(40));
    cache.set('b', snap(40));
    cache.set('a', snap(20));
    cache.set('c', snap(40));

    expect([...cache.keys()]).toEqual(['a', 'c']);
    expect(cache.bytes).toBe(60);
  });

  it('evicts oldest entries when exceeding maxBytes', () => {
    const cache = new SnapLru(10, 100);

    cache.set('a', snap(40));
    cache.set('b', snap(40));
    cache.set('c', snap(40));

    expect([...cache.keys()]).toEqual(['b', 'c']);
    expect(cache.bytes).toBe(80);
  });

  it('counts branch screenshot urls toward the byte budget', () => {
    const cache = new SnapLru(10, 100);

    cache.set('a', snap(30, '/', ['y'.repeat(30)]));
    cache.set('b', snap(30, '/', ['z'.repeat(30)]));

    expect([...cache.keys()]).toEqual(['b']);
    expect(cache.bytes).toBe(60);
  });

  it('updates tracked bytes on delete and clear', () => {
    const cache = new SnapLru(10, 100);

    cache.set('a', snap(40));
    cache.set('b', snap(30));
    expect(cache.bytes).toBe(70);

    cache.delete('a');
    expect(cache.bytes).toBe(30);

    cache.clear();
    expect(cache.bytes).toBe(0);
    expect(cache.size).toBe(0);
  });

  it('caps sessionSnaps with the default entry and byte limits', () => {
    sessionSnaps.clear();

    for (let i = 0; i < SNAP_MAX_ENTRIES + 5; i++) {
      sessionSnaps.set(`page-${i}`, snap(16));
    }

    expect(sessionSnaps.size).toBe(SNAP_MAX_ENTRIES);
    expect(sessionSnaps.has('page-0')).toBe(false);
    expect(sessionSnaps.has(`page-${SNAP_MAX_ENTRIES + 4}`)).toBe(true);
    expect(SNAP_MAX_BYTES).toBe(30 * 1024 * 1024);

    sessionSnaps.clear();
  });
});
