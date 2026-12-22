import { DEFAULT_EDITOR_MODE, EditorMode } from './editor-mode';

export type Seed = { place: EditorMode; board: string | null; saved: boolean };

export type SeedStore = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'feega.place';

const FIRST: Seed = { place: DEFAULT_EDITOR_MODE, board: null, saved: false };

const browserStore = (): SeedStore | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function readSeed(store: SeedStore | null = browserStore()): Seed {
  try {
    const saved = JSON.parse(store?.getItem(KEY) ?? 'null') as { place?: unknown; board?: unknown } | null;
    const place = Object.values(EditorMode).find((one) => one === saved?.place);

    return place ? { place, board: typeof saved?.board === 'string' ? saved.board : null, saved: true } : FIRST;
  } catch {
    return FIRST;
  }
}

export function writeSeed(seed: Omit<Seed, 'saved'>, store: SeedStore | null = browserStore()) {
  try {
    store?.setItem(KEY, JSON.stringify(seed));
  } catch {
    return;
  }
}
