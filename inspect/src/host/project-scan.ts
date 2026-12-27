import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';
import { isCrowded } from './crowded';

export const SKIPPED_DIRS = new Set(['node_modules', '.git', '.svelte-kit', '.next', '.nuxt', '.astro', '.output', '.vercel', '.turbo', '.feega', 'dist', 'build', 'out', 'coverage']);
const SOURCE_FILE = /\.(tsx|jsx|ts|js|svelte|vue|astro|html)$/;
const MAX_FILES = 200;
const MAX_DEPTH = 6;
const NATIVE_ADDON = '../../../packages/native/feega-native.darwin-arm64.node';

type NativeScanner = { scanProject: (root: string) => string[] };

let cachedNative: NativeScanner | null | undefined;

function loadNative(): NativeScanner | null {
  if (cachedNative !== undefined) {
    return cachedNative;
  }
  try {
    const req = createRequire(typeof __filename === 'string' ? __filename : import.meta.url);
    cachedNative = req(resolve(__dirname, NATIVE_ADDON)) as NativeScanner;
  } catch {
    cachedNative = null;
  }
  return cachedNative;
}

export type Scan = { sheets: string[]; sources: string[] };

const isSheet = (name: string) => name.endsWith('.css') && !name.endsWith('.min.css');

const isSource = (name: string) => SOURCE_FILE.test(name) && !name.endsWith('.d.ts') && !name.endsWith('.min.js');

const depthOf = (rel: string): number => rel.split('/').length - 1;

async function walk(dir: string, depth: number, found: Scan, max: number): Promise<void> {
  if (depth > MAX_DEPTH) {
    return;
  }
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !SKIPPED_DIRS.has(entry.name)) {
      await walk(path, depth + 1, found, max);
      continue;
    }
    if (entry.isFile() && isSheet(entry.name) && found.sheets.length < max) {
      found.sheets.push(path);
    }
    if (entry.isFile() && isSource(entry.name) && found.sources.length < max) {
      found.sources.push(path);
    }
  }
}

export async function scanProject(root: string, max = MAX_FILES): Promise<Scan> {
  const found: Scan = { sheets: [], sources: [] };
  if (isCrowded(root)) {
    return found;
  }
  const native = loadNative();
  if (native) {
    for (const rel of native.scanProject(root)) {
      if (depthOf(rel) > MAX_DEPTH) {
        continue;
      }
      const name = basename(rel);
      const path = join(root, rel);
      if (isSheet(name) && found.sheets.length < max) {
        found.sheets.push(path);
      }
      if (isSource(name) && found.sources.length < max) {
        found.sources.push(path);
      }
      if (found.sheets.length >= max && found.sources.length >= max) {
        break;
      }
    }
    return found;
  }
  await walk(root, 0, found, max);
  return found;
}

const FILE_DEPTH = 10;

async function collect(dir: string, depth: number, accept: RegExp, found: string[], max: number): Promise<void> {
  if (depth > FILE_DEPTH || found.length >= max) {
    return;
  }
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !SKIPPED_DIRS.has(entry.name)) {
      await collect(path, depth + 1, accept, found, max);
    }
    if (entry.isFile() && accept.test(entry.name) && found.length < max) {
      found.push(path);
    }
  }
}

export async function listFiles(root: string, accept: RegExp, max: number): Promise<string[]> {
  if (isCrowded(root)) {
    return [];
  }
  const found: string[] = [];
  const native = loadNative();
  if (native) {
    for (const rel of native.scanProject(root)) {
      if (found.length >= max) {
        break;
      }
      if (depthOf(rel) > FILE_DEPTH) {
        continue;
      }
      if (accept.test(basename(rel))) {
        found.push(join(root, rel));
      }
    }
    return found;
  }
  await collect(root, 0, accept, found, max);

  return found;
}
