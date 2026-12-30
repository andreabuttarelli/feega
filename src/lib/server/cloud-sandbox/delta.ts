export type TreeEntry = { path: string; mode: string; type: string; sha: string };

export type DeltaFile = { path: string; exec: boolean; content: string };

export type Delta = { before: Record<string, string>; files: DeltaFile[] };

export enum DeltaRefusal {
  TooLarge = 'too-large',
  Unavailable = 'unavailable'
}

type Fetched = { entries: TreeEntry[]; truncated: boolean };

export type DeltaSource = {
  tree: (sha: string) => Promise<Fetched | null>;
  blob: (sha: string) => Promise<Uint8Array | null>;
};

export const DELTA_MAX_FILES = 150;
export const DELTA_MAX_BYTES = 3_000_000;
const FETCH_AT_ONCE = 24;
const EXEC_MODE = '100755';
const FILE_MODES: ReadonlySet<string> = new Set(['100644', EXEC_MODE]);

const filesOf = (entries: TreeEntry[]): Map<string, TreeEntry> => new Map(entries.filter((entry) => entry.type === 'blob' && FILE_MODES.has(entry.mode)).map((entry) => [entry.path, entry]));

export const shasOfEntries = (entries: Pick<TreeEntry, 'path' | 'mode' | 'sha'>[]): Record<string, string> => Object.fromEntries(entries.filter((entry) => FILE_MODES.has(entry.mode)).map((entry) => [entry.path, entry.sha]));

export function changedBetween(from: TreeEntry[], to: TreeEntry[]): { before: Record<string, string>; fetch: TreeEntry[] } {
  const old = filesOf(from);
  const next = filesOf(to);
  const before: Record<string, string> = {};
  const fetch: TreeEntry[] = [];

  for (const path of new Set([...old.keys(), ...next.keys()])) {
    const was = old.get(path);
    const now = next.get(path);
    if (was?.sha === now?.sha && was?.mode === now?.mode) {
      continue;
    }
    if (was) {
      before[path] = was.sha;
    }
    if (now) {
      fetch.push(now);
    }
  }

  return { before, fetch };
}

async function inBatches<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const done: R[] = [];
  for (let at = 0; at < items.length; at += FETCH_AT_ONCE) {
    done.push(...(await Promise.all(items.slice(at, at + FETCH_AT_ONCE).map(run))));
  }

  return done;
}

export async function deltaOf(source: DeltaSource, from: string, to: string): Promise<Delta | DeltaRefusal> {
  const [old, next] = await Promise.all([source.tree(from), source.tree(to)]);
  if (!old || !next) {
    return DeltaRefusal.Unavailable;
  }
  if (old.truncated || next.truncated) {
    return DeltaRefusal.TooLarge;
  }

  const { before, fetch } = changedBetween(old.entries, next.entries);
  if (fetch.length > DELTA_MAX_FILES) {
    return DeltaRefusal.TooLarge;
  }

  const blobs = await inBatches(fetch, (entry) => source.blob(entry.sha));
  if (blobs.some((bytes) => bytes === null)) {
    return DeltaRefusal.Unavailable;
  }

  const size = blobs.reduce((sum, bytes) => sum + (bytes as Uint8Array).length, 0);
  if (size > DELTA_MAX_BYTES) {
    return DeltaRefusal.TooLarge;
  }

  return { before, files: fetch.map((entry, at) => ({ path: entry.path, exec: entry.mode === EXEC_MODE, content: Buffer.from(blobs[at] as Uint8Array).toString('base64') })) };
}
