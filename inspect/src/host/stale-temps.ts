import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { TEMP_SUFFIX } from './atomic-write-all';

const STALE_AFTER_MS = 3_600_000;
const SKIPPED_FOLDERS = new Set(['node_modules', '.git', '.next', '.nuxt', '.svelte-kit', '.astro', 'dist', 'build']);

async function sweep(folder: string, now: number) {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() && !SKIPPED_FOLDERS.has(entry.name)) {
      await sweep(path, now);
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(`.${TEMP_SUFFIX}`) && now - ((await stat(path).catch(() => null))?.mtimeMs ?? now) > STALE_AFTER_MS) {
      await rm(path, { force: true });
    }
  }
}

export const removeStaleTemps = (root: string, now = Date.now()) => sweep(root, now);
