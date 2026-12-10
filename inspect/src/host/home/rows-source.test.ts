import { describe, expect, it, vi } from 'vitest';
import { countBucket, homeRowSource } from './rows-source';
import { SCAN } from './scan-table';
import type { ScanFs } from './scan';

const MANIFEST = JSON.stringify({ scripts: { dev: 'next dev' }, dependencies: { next: '14' } });

const fsOf = (manifests: Record<string, string>): ScanFs => ({
  dirs: async (dir) => (dir === '/home/me/code' ? ['app-b'] : []),
  manifest: async (dir) => manifests[dir] ?? null,
  modified: async () => 50,
  real: async (dir) => dir
});

describe('the rows of the browser home', () => {
  it('lists recents of the desktop app that still exist, then what the scan finds', async () => {
    const source = homeRowSource({
      home: '/home/me',
      settingsText: async () => JSON.stringify({ recents: [{ dir: '/gone', at: 9 }, { dir: '/work/app-a', at: 8 }] }),
      fs: fsOf({ '/work/app-a': MANIFEST, '/home/me/code/app-b': MANIFEST }),
      now: () => 0,
      rules: SCAN,
      scanned: () => undefined
    });

    const rows = await source();

    expect(rows.map((row) => row.dir)).toEqual(['/work/app-a', '/home/me/code/app-b']);
    expect(rows[0].framework).toBe('next');
  });

  it('reports only how many it found, never where', async () => {
    const scanned = vi.fn();
    const source = homeRowSource({ home: '/home/me', settingsText: async () => null, fs: fsOf({ '/home/me/code/app-b': MANIFEST }), now: () => 0, rules: SCAN, scanned });

    await source();

    expect(scanned).toHaveBeenCalledWith('1-5');
  });

  it('buckets counts', () => {
    expect([0, 1, 5, 6, 20, 21].map(countBucket)).toEqual(['0', '1-5', '1-5', '6-20', '6-20', '21+']);
  });
});
