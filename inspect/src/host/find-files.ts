import { readdir } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { Access, protectedPath } from '../../../packages/share-protocol/src/file-path';

export const FIND_LIMIT = 40;

const MAX_VISITED = 20_000;
const MAX_DEPTH = 8;
const SKIPPED = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.svelte-kit', '.turbo', '.cache', 'coverage', '.feega']);

export async function findFiles(root: string, query: string): Promise<string[]> {
  const needle = query.trim().toLowerCase();
  const found: string[] = [];
  let visited = 0;

  async function walk(dir: string, at: string, depth: number): Promise<void> {
    const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);

    for (const entry of entries) {
      if (found.length >= FIND_LIMIT || visited++ > MAX_VISITED) {
        return;
      }

      const path = posix.join(at, entry.name);
      if (protectedPath(path, Access.Read)) {
        continue;
      }

      if (entry.isDirectory() && !SKIPPED.has(entry.name) && depth < MAX_DEPTH) {
        await walk(join(dir, entry.name), path, depth + 1);
        continue;
      }

      if (entry.isFile() && path.toLowerCase().includes(needle)) {
        found.push(path);
      }
    }
  }

  await walk('', '', 0);

  return found;
}
