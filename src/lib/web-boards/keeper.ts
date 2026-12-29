import type { ItemKind } from '../../../packages/boards/src/model';
import type { BoardEdits, Sheet } from './edits';

export type Kept = { base: Sheet; local: Sheet; sent: BoardEdits | null; contents: { kind: ItemKind; sha: string; content: string }[]; atMs: number };

export type Keeper = { put: (key: string, kept: Kept) => Promise<void>; remove: (key: string) => Promise<void>; under: (prefix: string) => Promise<[string, Kept][]> };

export function memoryKeeper(): Keeper {
  const rows = new Map<string, Kept>();

  return {
    put: async (key, kept) => void rows.set(key, structuredClone(kept)),
    remove: async (key) => void rows.delete(key),
    under: async (prefix) => [...rows].filter(([key]) => key.startsWith(prefix))
  };
}

const NAME = 'feega-board-edits';
const STORE = 'kept';
const VERSION = 1;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function opened(): Promise<IDBDatabase> {
  const request = indexedDB.open(NAME, VERSION);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);

  return done(request);
}

export function browserKeeper(): Keeper {
  const base = opened();
  const store = async (mode: IDBTransactionMode) => (await base).transaction(STORE, mode).objectStore(STORE);
  void base.catch(() => undefined);

  return {
    put: async (key, kept) => void (await done((await store('readwrite')).put(JSON.parse(JSON.stringify(kept)), key))),
    remove: async (key) => void (await done((await store('readwrite')).delete(key))),
    async under(prefix) {
      const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
      const rows = await store('readonly');
      const [keys, values] = await Promise.all([done(rows.getAllKeys(range)), done(rows.getAll(range))]);

      return keys.map((key, at) => [String(key), values[at] as Kept]);
    }
  };
}
