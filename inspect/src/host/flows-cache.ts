import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { StoredSnap } from '../webview/canvas-snaps';

export const CACHE_LIMIT = 400;
export const CACHE_BYTES = 100 * 1024 * 1024;
const CACHE_VERSION = 1;
const HASH_LENGTH = 24;
const RENDERER_FILES = ['capture.js', 'capture-lib.js', 'freeze.js'];
const JSON_SUFFIX = '.json';
const TEMP_SUFFIX = '.tmp';

export type CachedSnap = { key: string; target: string; files: string[]; snap: StoredSnap };

type Stored = CachedSnap & { v: number; savedAt: number; renderer: string; head: string };

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, HASH_LENGTH);

export async function rendererOf(bridgeDir: string): Promise<string> {
  const parts = await Promise.all(RENDERER_FILES.map((name) => readFile(join(bridgeDir, name), 'utf8').catch(() => '')));

  return hashOf(parts.join('\0'));
}

const isStored = (raw: unknown): raw is Stored => {
  const one = raw as Partial<Stored> | null;

  return typeof one === 'object' && one !== null && one.v === CACHE_VERSION && typeof one.key === 'string' && typeof one.target === 'string' && typeof one.savedAt === 'number' && typeof one.renderer === 'string' && typeof one.head === 'string' && Array.isArray(one.files) && typeof one.snap?.url === 'string';
};

async function readStored(file: string): Promise<Stored | null> {
  try {
    const raw: unknown = JSON.parse(await readFile(file, 'utf8'));

    return isStored(raw) ? raw : null;
  } catch {
    return null;
  }
}

const SOURCE_FILE = /\.(svelte|vue|astro|[cm]?[jt]sx?|mdx?|css|scss|sass|less|html)$/;
const SKIPPED_FOLDERS = new Set(['node_modules', '.git', '.svelte-kit', '.next', '.nuxt', '.astro', '.output', '.vercel', '.turbo', '.feega', 'dist', 'build', 'out', 'coverage']);
const WALK_LIMIT = 20000;

async function newestSourceMs(root: string): Promise<number> {
  let newest = 0;
  let seen = 0;
  const pending = [root];
  while (pending.length > 0 && seen < WALK_LIMIT) {
    const folder = pending.pop()!;
    for (const item of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
      seen++;
      if (item.isDirectory() && !SKIPPED_FOLDERS.has(item.name)) {
        pending.push(join(folder, item.name));
      }
      if (item.isFile() && SOURCE_FILE.test(item.name)) {
        newest = Math.max(newest, (await stat(join(folder, item.name)).catch(() => null))?.mtimeMs ?? 0);
      }
    }
  }

  return newest;
}

export function flowsCache({ dir, root, renderer = '', head = '' }: { dir: string; root: string; renderer?: string; head?: string }) {
  const folder = join(dir, hashOf(root));
  const nameOf = (key: string, target: string) => `${hashOf(`${key}\0${target}`)}${JSON_SUFFIX}`;

  const names = async () => (await readdir(folder).catch(() => [] as string[])).filter((name) => name.endsWith(JSON_SUFFIX));

  async function prune() {
    const found = await Promise.all((await names()).map(async (name) => {
      const info = await stat(join(folder, name)).catch(() => null);

      return { name, at: info?.mtimeMs ?? 0, bytes: info?.size ?? 0 };
    }));
    const newest = found.sort((a, b) => b.at - a.at);
    let used = 0;
    const kept = newest.slice(0, CACHE_LIMIT).filter((one) => (used += one.bytes) <= CACHE_BYTES);
    const surplus = newest.filter((one) => !kept.includes(one));
    await Promise.all(surplus.map(({ name }) => rm(join(folder, name), { force: true })));
  }

  return {
    async save(entries: CachedSnap[]) {
      await mkdir(folder, { recursive: true });
      const savedAt = Date.now();
      for (const entry of entries) {
        const file = join(folder, nameOf(entry.key, entry.target));
        const stored: Stored = { v: CACHE_VERSION, savedAt, renderer, head, ...entry };
        await writeFile(file + TEMP_SUFFIX, JSON.stringify(stored));
        await rename(file + TEMP_SUFFIX, file);
      }
      await prune();
    },
    async loadFirst() {
      const stored: Stored[] = [];
      for (const name of await names()) {
        const one = await readStored(join(folder, name));
        if (!one) {
          continue;
        }
        if (one.renderer !== renderer) {
          await rm(join(folder, name), { force: true });
          continue;
        }
        stored.push(one);
      }
      const entries: CachedSnap[] = stored.map(({ key, target, files, snap }) => ({ key, target, files, snap }));

      async function stale(): Promise<string[]> {
        const moved = stored.filter((one) => one.head !== head);
        const rest = stored.filter((one) => one.head === head);
        const known = rest.filter((one) => one.files.length > 0);
        const unknown = rest.filter((one) => one.files.length === 0);
        const changed = await Promise.all(known.map(async (one) => ({ key: one.key, newer: (await Promise.all(one.files.map(async (file) => ((await stat(join(root, file)).catch(() => null))?.mtimeMs ?? 0) > one.savedAt))).some(Boolean) })));
        const walked = unknown.length > 0 ? await newestSourceMs(root) : 0;

        return [...moved.map((one) => one.key), ...changed.filter((one) => one.newer).map((one) => one.key), ...unknown.filter((one) => walked > one.savedAt).map((one) => one.key)];
      }

      return { entries, stale };
    },
    async load(): Promise<CachedSnap[]> {
      const loaded: CachedSnap[] = [];
      const newest = await newestSourceMs(root);
      for (const name of await names()) {
        const stored = await readStored(join(folder, name));
        if (!stored) {
          continue;
        }
        if (stored.renderer !== renderer || stored.head !== head || newest > stored.savedAt) {
          await rm(join(folder, name), { force: true });
          continue;
        }
        loaded.push({ key: stored.key, target: stored.target, files: stored.files, snap: stored.snap });
      }

      return loaded;
    }
  };
}
