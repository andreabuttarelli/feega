import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const ENTRY = join(__dirname, 'main.ts');
const INSPECT = resolve(__dirname, '..', '..');
const VALUE_IMPORT = /(?:import|export)\s+(?!type\b)[^'"]*?from\s+'(\.{1,2}\/[^']+)'|import\s+'(\.{1,2}\/[^']+)'/g;
const NODE_IMPORT = /from\s+'node:[^']+'/;
const EXTENSIONS = ['', '.ts', '.svelte', '.svelte.ts', '/index.ts'];

const resolved = (from: string, spec: string): string | null => {
  const base = resolve(dirname(from), spec);

  return EXTENSIONS.map((ext) => base + ext).find((path) => existsSync(path) && /\.(ts|svelte)$/.test(path)) ?? null;
};

function reachableFrom(entry: string): Map<string, string> {
  const seen = new Map<string, string>();
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) {
      continue;
    }
    const source = readFileSync(file, 'utf8');
    seen.set(file, source);
    for (const match of source.matchAll(VALUE_IMPORT)) {
      const next = resolved(file, match[1] ?? match[2]);
      if (next) {
        queue.push(next);
      }
    }
  }

  return seen;
}

it('the webview bundle reaches no node module', () => {
  const offenders = [...reachableFrom(ENTRY)].filter(([, source]) => NODE_IMPORT.test(source)).map(([file]) => file.replace(`${INSPECT}/`, ''));

  expect(offenders).toEqual([]);
});
