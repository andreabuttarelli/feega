import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const SKIPPED = new Set(['node_modules', '.git', '.svelte-kit', '.next', '.nuxt', '.astro', '.output', '.vercel', '.turbo', '.feega', 'dist', 'build', 'out', 'coverage', '.cache']);
const SOURCE = /\.(svelte|vue|astro|[cm]?[jt]sx?|mdx?|html|xml)$/;
const WALK_LIMIT = 30000;

export type ProjectFiles = { list: string[]; read: (file: string) => string; mtimes: Record<string, number> };

export function memoryFiles(sources: Record<string, string>): ProjectFiles {
  return { list: Object.keys(sources).sort(), read: (file) => sources[file] ?? '', mtimes: {} };
}

export async function diskFiles(root: string): Promise<ProjectFiles> {
  const list: string[] = [];
  const mtimes: Record<string, number> = {};
  const texts = new Map<string, string>();
  const pending = ['.'];

  while (pending.length > 0 && list.length < WALK_LIMIT) {
    const folder = pending.pop()!;
    for (const item of await readdir(join(root, folder), { withFileTypes: true }).catch(() => [])) {
      const path = folder === '.' ? item.name : `${folder}/${item.name}`;
      if (item.isDirectory() && !SKIPPED.has(item.name)) {
        pending.push(path);
      }
      if (item.isFile() && SOURCE.test(item.name)) {
        list.push(path);
      }
    }
  }
  await Promise.all(
    list.map(async (file) => {
      mtimes[file] = (await stat(join(root, file)).catch(() => null))?.mtimeMs ?? 0;
      texts.set(file, await readFile(join(root, file), 'utf8').catch(() => ''));
    })
  );

  return { list: list.sort(), read: (file) => texts.get(file) ?? '', mtimes };
}
