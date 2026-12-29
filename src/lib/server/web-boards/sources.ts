import { ENTRY_SCRIPT, POSTCSS_CONFIGS, TAILWIND_CONFIGS, baseOf, candidatesOf, dirOf, joinPath } from '../../../../packages/board-render/src/project';
import { HEAD_FILES } from '../../../../packages/source-map/src/head-tags';
import { ROOT_LAYOUTS, styleImportsOf } from '../../../../packages/source-map/src/layout-imports';
import { LIMITS } from './limits';
import type { RepoFiles } from './repo-files';

const MODULE_SPECIFIER = /(?:\bfrom|\bimport|\brequire\s*\()\s*\(?\s*["']([^"'\n]+)["']/g;
const CSS_SPECIFIER = /@import\s+(?:url\()?["']([^"']+)["']/g;
const HTML_ENTRY = 'index.html';

const specifiersIn = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map((match) => match[1]);

type Follow = (text: string, path: string) => string[][];

const FOLLOWS: [RegExp, Follow][] = [
  [/\.(tsx|ts|jsx|js|svelte)$/, (text, path) => specifiersIn(text, MODULE_SPECIFIER).flatMap((spec) => (baseOf(spec, path) === null ? [] : [candidatesOf(baseOf(spec, path)!)]))],
  [/\.css$/, (text, path) => specifiersIn(text, CSS_SPECIFIER).filter((spec) => spec.startsWith('.')).map((spec) => [joinPath(dirOf(path), spec)])]
];

export async function sourcesOf(files: RepoFiles, frames: string[]): Promise<Record<string, string>> {
  const read: Record<string, string> = {};
  const checked = new Set<string>();
  let spent = 0;
  let lookups = 0;
  let full = false;

  const limitReached = (): boolean => full || Object.keys(read).length >= LIMITS.sourceFiles || spent >= LIMITS.sourceBytes || lookups >= LIMITS.sourceLookups;

  async function take(candidates: string[]): Promise<{ path: string; text: string } | null> {
    for (const path of candidates) {
      if (limitReached()) {
        return null;
      }
      if (path in read) {
        return null;
      }
      if (checked.has(path)) {
        continue;
      }
      checked.add(path);
      lookups += 1;
      const entry = await files.file(path);
      if (!entry) {
        continue;
      }
      if (entry.size > LIMITS.textBytes) {
        return null;
      }
      if (spent + entry.size > LIMITS.sourceBytes || Object.keys(read).length >= LIMITS.sourceFiles) {
        full = true;

        return null;
      }
      spent += entry.size;
      read[path] = (await files.blob(entry.sha)).toString('utf8');

      return { path, text: read[path] };
    }

    return null;
  }

  const queue: string[][] = [];

  async function follow(candidates: string[]): Promise<void> {
    const found = await take(candidates);
    if (found) {
      queue.push(...(FOLLOWS.find(([pattern]) => pattern.test(found.path))?.[1](found.text, found.path) ?? []));
    }
  }

  if (frames.length === 0) {
    return read;
  }

  for (const path of ['package.json', ...TAILWIND_CONFIGS, ...POSTCSS_CONFIGS, ...HEAD_FILES]) {
    await take([path]);
  }

  const entryScript = ENTRY_SCRIPT.exec((await take([HTML_ENTRY]))?.text ?? read[HTML_ENTRY] ?? '')?.[1];
  if (entryScript) {
    await take([entryScript]);
  }

  for (const layout of ROOT_LAYOUTS) {
    const found = await take([layout]);
    const imports = styleImportsOf(found?.text ?? read[layout] ?? '', layout);
    queue.push(...imports.filter((spec) => spec.startsWith('/') && spec.endsWith('.css')).map((spec) => [spec.slice(1)]));
  }

  queue.push(...frames.map((frame) => [frame]));
  for (let next = queue.shift(); next && !limitReached(); next = queue.shift()) {
    await follow(next);
  }

  return read;
}
