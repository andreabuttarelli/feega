import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const ENTRY = join(__dirname, 'main.ts');
const INSPECT = resolve(__dirname, '..', '..');
const PACKAGES = resolve(INSPECT, '..', 'packages');
const STATIC_IMPORT = /(?:import|export)\s+(?!type\b)[^'"]*?from\s+'([^']+)'|import\s+'([^']+)'/g;
const DYNAMIC_IMPORT = /\bimport\(\s*'([^']+)'\s*\)/g;
const FEEGA_PACKAGE = /^@feega\/([^/]+)\/(.+)$/;
const SOURCE_FILE = /\.(ts|svelte)$/;
const EXTENSIONS = ['', '.ts', '.svelte', '.svelte.ts', '/index.ts'];
const NODE_BUILTINS = new Set(builtinModules.filter((name) => !name.startsWith('_')));

const isNodeModule = (spec: string): boolean => spec.startsWith('node:') || NODE_BUILTINS.has(spec.split('/')[0]);

const withExtension = (base: string): string | null => EXTENSIONS.map((ext) => base + ext).find((path) => existsSync(path) && SOURCE_FILE.test(path)) ?? null;

const resolved = (from: string, spec: string, packages: string): string | null => {
  const feega = FEEGA_PACKAGE.exec(spec);
  if (feega) {
    return withExtension(join(packages, feega[1], 'src', feega[2]));
  }
  if (spec.startsWith('.')) {
    return withExtension(resolve(dirname(from), spec));
  }

  return null;
};

const specifiersOf = (source: string): string[] => [...source.matchAll(STATIC_IMPORT), ...source.matchAll(DYNAMIC_IMPORT)].map((match) => match[1] ?? match[2]);

function nodeImporters(entry: string, packages: string): string[] {
  const seen = new Set<string>();
  const offenders: string[] = [];
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    const specs = specifiersOf(readFileSync(file, 'utf8'));
    if (specs.some(isNodeModule)) {
      offenders.push(file);
    }
    for (const spec of specs) {
      const next = resolved(file, spec, packages);
      if (next) {
        queue.push(next);
      }
    }
  }

  return offenders;
}

function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'webview-guard-'));
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), source);
  }

  return root;
}

it('the webview bundle reaches no node module', () => {
  const offenders = nodeImporters(ENTRY, PACKAGES).map((file) => file.replace(`${INSPECT}/`, ''));

  expect(offenders).toEqual([]);
});

it('catches a node module reached through a re-export chain', () => {
  const root = fixture({
    'main.ts': "import { Kind } from './kinds';",
    'kinds.ts': "export { Kind } from './store';",
    'store.ts': "import { mkdir } from 'node:fs/promises';\nexport enum Kind { A }"
  });

  expect(nodeImporters(join(root, 'main.ts'), root)).toEqual([join(root, 'store.ts')]);
});

it('catches a node builtin imported without the node: prefix', () => {
  const root = fixture({ 'main.ts': "import { mkdir } from 'fs/promises';" });

  expect(nodeImporters(join(root, 'main.ts'), root)).toEqual([join(root, 'main.ts')]);
});

it('catches a node module behind a dynamic import', () => {
  const root = fixture({ 'main.ts': "const write = () => import('./writer');", 'writer.ts': "import { mkdir } from 'node:fs';" });

  expect(nodeImporters(join(root, 'main.ts'), root)).toEqual([join(root, 'writer.ts')]);
});

it('catches a node module inside a workspace package', () => {
  const root = fixture({
    'main.ts': "import { x } from '@feega/shared/atomic';",
    'shared/src/atomic.ts': "import { mkdir } from 'node:fs/promises';"
  });

  expect(nodeImporters(join(root, 'main.ts'), root)).toEqual([join(root, 'shared/src/atomic.ts')]);
});

it('ignores type-only imports of node modules', () => {
  const root = fixture({ 'main.ts': "import type { Stats } from 'node:fs';" });

  expect(nodeImporters(join(root, 'main.ts'), root)).toEqual([]);
});
