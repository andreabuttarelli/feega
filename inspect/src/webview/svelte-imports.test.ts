import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const WEBVIEW = __dirname;
const NAMED_RELATIVE_IMPORT = /import\s+(type\s+)?\{([^}]+)\}\s+from\s+'(\.\/[^']+)'/g;
const DECLARED_EXPORT = /export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|enum)\s+(\w+)/g;
const LISTED_EXPORT = /export\s+\{([^}]+)\}/g;
const REEXPORT_ALL = /export\s+\*/;

type Missing = { file: string; name: string; from: string };

const namesIn = (list: string) =>
  list
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith('type '));

const importedNames = (list: string) => namesIn(list).map((part) => part.split(/\s+as\s+/)[0].trim());

const listedNames = (list: string) => namesIn(list).map((part) => part.split(/\s+as\s+/).pop()!.trim());

function exportedBy(source: string): Set<string> | 'any' {
  if (REEXPORT_ALL.test(source)) {
    return 'any';
  }

  const declared = [...source.matchAll(DECLARED_EXPORT)].map((match) => match[1]);
  const listed = [...source.matchAll(LISTED_EXPORT)].flatMap((match) => listedNames(match[1]));

  return new Set([...declared, ...listed]);
}

function missingIn(file: string): Missing[] {
  const source = readFileSync(join(WEBVIEW, file), 'utf8');
  const missing: Missing[] = [];

  for (const [, typeOnly, list, from] of source.matchAll(NAMED_RELATIVE_IMPORT)) {
    const target = join(WEBVIEW, `${from}.ts`);
    if (typeOnly || !existsSync(target)) {
      continue;
    }

    const exported = exportedBy(readFileSync(target, 'utf8'));
    importedNames(list)
      .filter((name) => exported !== 'any' && !exported.has(name))
      .forEach((name) => missing.push({ file, name, from }));
  }

  return missing;
}

it('every name a Svelte component imports from a sibling module is exported there', () => {
  const components = readdirSync(WEBVIEW).filter((file) => file.endsWith('.svelte'));

  expect(components.flatMap(missingIn)).toEqual([]);
});
