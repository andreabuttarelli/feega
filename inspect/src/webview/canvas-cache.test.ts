import { describe, expect, it } from 'vitest';
import { adoptCache, unsavedSnaps } from './canvas-cache';
import type { StoredSnap } from './canvas-snaps';

const snap = (target: string, url = 'data:image/png;base64,AA'): StoredSnap => ({ url, height: 900, capped: false, target });

describe('the pictures the Flows canvas keeps between sessions', () => {
  it('shows a cached picture when nothing fresher is held', () => {
    const store = new Map<string, StoredSnap>();

    const added = adoptCache(store, [{ key: '/::desktop', target: '/', files: [], snap: snap('/') }]);

    expect(added).toBe(1);
    expect(store.get('/::desktop')?.target).toBe('/');
  });

  it('never replaces a picture taken in this session', () => {
    const fresh = snap('/', 'data:image/png;base64,FRESH');
    const store = new Map([['/::desktop', fresh]]);

    expect(adoptCache(store, [{ key: '/::desktop', target: '/', files: [], snap: snap('/', 'data:image/png;base64,OLD') }])).toBe(0);
    expect(store.get('/::desktop')).toBe(fresh);
  });

  it('does not send a cached picture back to be saved again', () => {
    const store = new Map<string, StoredSnap>();
    adoptCache(store, [{ key: '/::desktop', target: '/', files: [], snap: snap('/') }]);

    expect(unsavedSnaps(store, () => [])).toEqual([]);
  });

  it('sends a new picture once, with the files its page is made of', () => {
    const store = new Map([['/a::desktop', snap('/a')]]);

    const first = unsavedSnaps(store, (key) => [`src/${key}.svelte`]);

    expect(first).toEqual([{ key: '/a::desktop', target: '/a', files: ['src/' + '/a::desktop' + '.svelte'], snap: store.get('/a::desktop') }]);
    expect(unsavedSnaps(store, () => [])).toEqual([]);
  });

  it('sends a picture again when it was retaken', () => {
    const store = new Map([['/a::desktop', snap('/a')]]);
    unsavedSnaps(store, () => []);

    store.set('/a::desktop', snap('/a', 'data:image/png;base64,NEW'));

    expect(unsavedSnaps(store, () => [])).toHaveLength(1);
  });
});
