import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

const LOCAL_IMPORT = /from\s+['"](\.[^'"]+)['"]/g;
const SUFFIXES = ['', '.tsx', '.ts', '.jsx', '.js', '.svelte', '.vue', '.astro', '.css', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

async function readIn(root: string, path: string): Promise<string | null> {
  for (const suffix of SUFFIXES) {
    const text = await readFile(join(root, `${path}${suffix}`), 'utf8').catch(() => null);
    if (text !== null) {
      return text;
    }
  }

  return null;
}

export function fingerprintOf(root: string) {
  return async (file: string): Promise<Record<string, string>> => {
    const top = await readIn(root, file);
    if (top === null) {
      return {};
    }
    const found: Record<string, string> = { [file]: hashOf(top) };
    for (const [, local] of top.matchAll(LOCAL_IMPORT)) {
      const path = relative(root, resolve(root, dirname(file), local));
      const text = path.startsWith('..') ? null : await readIn(root, path);
      if (text !== null) {
        found[path] = hashOf(text);
      }
    }

    return found;
  };
}
