import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { StoredSnap } from '../webview/canvas-snaps';

export const CACHE_LIMIT = 400;
const CACHE_VERSION = 1;
const HASH_LENGTH = 24;
const JSON_SUFFIX = '.json';
const TEMP_SUFFIX = '.tmp';

export type CachedSnap = { key: string; target: string; files: string[]; snap: StoredSnap };

type Stored = CachedSnap & { v: number; savedAt: number };

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);

const isStored = (raw: unknown): raw is Stored => {
  const one = raw as Partial<Stored> | null;

  return typeof one === 'object' && one !== null && one.v === CACHE_VERSION && typeof one.key === 'string' && typeof one.target === 'string' && typeof one.savedAt === 'number' && Array.isArray(one.files) && typeof one.snap?.url === 'string';
};

async function readStored(file: string): Promise<Stored | null> {
  try {
    const raw: unknown = JSON.parse(await readFile(file, 'utf8'));

    return isStored(raw) ? raw : null;
  } catch {
    return null;
  }
}

async function changedSince(root: string, files: string[], savedAt: number): Promise<boolean> {
  for (const file of files) {
    const info = await stat(join(root, file)).catch(() => null);
    if (info && info.mtimeMs > savedAt) {
      return true;
    }
  }

  return false;
}

export function flowsCache({ dir, root }: { dir: string; root: string }) {
  const folder = join(dir, hashOf(root));
  const nameOf = (key: string, target: string) => `${hashOf(`${key}\0${target}`)}${JSON_SUFFIX}`;

  const names = async () => (await readdir(folder).catch(() => [] as string[])).filter((name) => name.endsWith(JSON_SUFFIX));

  async function prune() {
    const found = await Promise.all((await names()).map(async (name) => ({ name, at: (await stat(join(folder, name)).catch(() => null))?.mtimeMs ?? 0 })));
    const surplus = found.sort((a, b) => b.at - a.at).slice(CACHE_LIMIT);
    await Promise.all(surplus.map(({ name }) => rm(join(folder, name), { force: true })));
  }

  return {
    async save(entries: CachedSnap[]) {
      await mkdir(folder, { recursive: true });
      const savedAt = Date.now();
      for (const entry of entries) {
        const file = join(folder, nameOf(entry.key, entry.target));
        const stored: Stored = { v: CACHE_VERSION, savedAt, ...entry };
        await writeFile(file + TEMP_SUFFIX, JSON.stringify(stored));
        await rename(file + TEMP_SUFFIX, file);
      }
      await prune();
    },
    async load(): Promise<CachedSnap[]> {
      const loaded: CachedSnap[] = [];
      for (const name of await names()) {
        const stored = await readStored(join(folder, name));
        if (!stored) {
          continue;
        }
        if (await changedSince(root, stored.files, stored.savedAt)) {
          await rm(join(folder, name), { force: true });
          continue;
        }
        loaded.push({ key: stored.key, target: stored.target, files: stored.files, snap: stored.snap });
      }

      return loaded;
    }
  };
}
