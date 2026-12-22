import { readFile, stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

const MAX_FILES = 300;
const EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.svelte', '.vue', '.css', '.scss', '.mjs', '/index.tsx', '/index.ts', '/index.jsx', '/index.js', '/index.svelte', '/index.vue'];
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"](\.{1,2}\/[^'"]*)['"]/g;

export const importsOf = (text: string): string[] => [...text.matchAll(IMPORT)].map((found) => found[1]);

const isFile = (path: string) => stat(path).then((found) => found.isFile(), () => false);

async function resolved(dir: string, from: string, spec: string): Promise<string | null> {
  const base = normalize(join(dirname(from), spec));
  for (const extension of EXTENSIONS) {
    if (await isFile(join(dir, base + extension))) {
      return base + extension;
    }
  }

  return null;
}

export async function scopeOf(dir: string, file: string): Promise<string[]> {
  if (!(await isFile(join(dir, file)))) {
    return [];
  }

  const seen = new Set<string>([file]);
  const queue = [file];
  while (queue.length > 0 && seen.size < MAX_FILES) {
    const at = queue.shift()!;
    const text = await readFile(join(dir, at), 'utf8').catch(() => '');
    for (const spec of importsOf(text)) {
      const next = await resolved(dir, at, spec);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }

  return [...seen].sort();
}
