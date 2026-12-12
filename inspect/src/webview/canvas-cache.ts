import type { CachedSnap } from '../host/flows-cache';
import type { StoredSnap } from './canvas-snaps';

const persisted = new WeakSet<StoredSnap>();

export function adoptCache(store: Map<string, StoredSnap>, entries: CachedSnap[]): number {
  let added = 0;
  for (const { key, snap } of entries) {
    if (store.has(key)) {
      continue;
    }
    persisted.add(snap);
    store.set(key, snap);
    added++;
  }

  return added;
}

export function unsavedSnaps(store: Map<string, StoredSnap>, filesOf: (key: string) => string[]): CachedSnap[] {
  const fresh = [...store].filter(([, snap]) => !persisted.has(snap));
  fresh.forEach(([, snap]) => persisted.add(snap));

  return fresh.map(([key, snap]) => ({ key, target: snap.target, files: filesOf(key), snap }));
}
