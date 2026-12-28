import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

const LOCAL_IMPORT = /(?:from\s*|import\s*|@import\s*(?:url\()?)['"](\.[^'"]+)['"]/g;
const SUFFIXES = ['', '.tsx', '.ts', '.jsx', '.js', '.svelte', '.vue', '.astro', '.css', '.scss', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
const MAX_DEPTH = 4;
const MAX_FILES = 60;
const MISSING = 'missing';

const hashOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

async function readIn(root: string, path: string): Promise<{ path: string; text: string } | null> {
  for (const suffix of SUFFIXES) {
    const text = await readFile(join(root, `${path}${suffix}`), 'utf8').catch(() => null);
    if (text !== null) {
      return { path: `${path}${suffix}`, text };
    }
  }

  return null;
}

export function fingerprintOf(root: string) {
  return async (file: string): Promise<Record<string, string>> => {
    const found: Record<string, string> = {};
    const walk = async (path: string, depth: number) => {
      const read = await readIn(root, path);
      if (read === null) {
        found[path] = MISSING;
        return;
      }
      if (found[read.path] !== undefined || Object.keys(found).length >= MAX_FILES) {
        return;
      }
      found[read.path] = hashOf(read.text);
      if (depth >= MAX_DEPTH) {
        return;
      }
      for (const [, local] of read.text.matchAll(LOCAL_IMPORT)) {
        const next = relative(root, resolve(root, dirname(read.path), local));
        if (!next.startsWith('..')) {
          await walk(next, depth + 1);
        }
      }
    };
    await walk(file, 0);

    return found[file] === MISSING ? {} : found;
  };
}
