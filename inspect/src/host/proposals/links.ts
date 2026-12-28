export type Edit = { path: string; isNewFile: boolean; added: string[]; removed: string[] };

const PACKAGE_FILE = 'package.json';
const WORD = /--[\w-]+|[A-Za-z_$][\w$-]*/g;
const DECLARATIONS = [/\b(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g, /(--[\w-]+)\s*:/g, /@keyframes\s+([\w-]+)/g, /\{#snippet\s+(\w+)/g, /\bid="([^"{}]+)"/g, /\.([A-Za-z_][\w-]*)(?=[^;{}()=]*\{)/g];
const BRACED = [/\b(?:const|let|var)\s*\{([^}]*)\}/g, /^\s*import\s[^{]*\{([^}]*)\}/g];
const DEFAULT_IMPORT = /^\s*import\s+(?:type\s+)?([A-Za-z_$][\w$]*)/g;
const EXPORTED = /\bexport\s+(?:default\s+)?(?:async\s+)?(?:const|let|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g;
const DEPENDENCY = /^\s*"([^"]+)"\s*:\s*"[~^>=<*\d]/g;
const TAG_OPEN = /(?<![\w$)\]])<([A-Za-z][\w:.-]*)(?=[\s/>]|$)/g;
const TAG_CLOSE = /<\/([A-Za-z][\w:.-]*)\s*>/g;
const SELF_CLOSED = /<[A-Za-z][\w:.-]*(?:\{(?:[^{}]|\{[^{}]*\})*\}|"[^"]*"|'[^']*'|[^<>{}"'])*?\/>/g;
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const PAIRS: [string, RegExp, RegExp][] = [['{}', /\{/g, /\}/g], ['()', /\(/g, /\)/g], ['[]', /\[/g, /\]/g], ['{#', /\{#/g, /\{\//g]];

const matches = (lines: string[], pattern: RegExp): string[] => lines.flatMap((line) => [...line.matchAll(pattern)].map((found) => found[1] ?? found[0]));

const baseName = (path: string) => path.split('/').pop()!.replace(/\..*$/, '');

const listed = (names: string) => names.split(',').map((one) => one.trim().split(/\s+as\s+|\s*:\s*/).pop()!).filter(Boolean);

function declared(path: string, lines: string[]): string[] {
  if (path.endsWith(PACKAGE_FILE)) {
    return matches(lines, DEPENDENCY);
  }

  return [...DECLARATIONS.flatMap((pattern) => matches(lines, pattern)), ...BRACED.flatMap((pattern) => matches(lines, pattern).flatMap(listed)), ...matches(lines, DEFAULT_IMPORT)];
}

function introduced(edit: Edit): string[] {
  if (edit.isNewFile) {
    return [baseName(edit.path), ...matches(edit.added, EXPORTED)];
  }
  const already = new Set(declared(edit.path, edit.removed));

  return declared(edit.path, edit.added).filter((name) => !already.has(name));
}

function dropped(edit: Edit): string[] {
  const still = new Set(declared(edit.path, edit.added));

  return declared(edit.path, edit.removed).filter((name) => !still.has(name));
}

const wordsOf = (lines: string[]) => new Set(lines.flatMap((line) => [...(line.match(WORD) ?? []), ...matches([line], /["']([^"']+)["']/g)]));

const needs = (of: Edit, other: Edit): boolean => {
  const addedWords = wordsOf(other.added);
  const removedWords = wordsOf(other.removed);

  return introduced(of).some((name) => addedWords.has(name)) || dropped(of).some((name) => removedWords.has(name));
};

function balanceOf(lines: string[]): Map<string, number> {
  const found = new Map<string, number>();
  const count = (key: string, by: number) => found.set(key, (found.get(key) ?? 0) + by);
  const text = lines.join('\n').replace(SELF_CLOSED, '');

  PAIRS.forEach(([key, open, close]) => count(key, (text.match(open)?.length ?? 0) - (text.match(close)?.length ?? 0)));
  [...text.matchAll(TAG_OPEN)].filter((tag) => !VOID_TAGS.has(tag[1])).forEach((tag) => count(`<${tag[1]}`, 1));
  [...text.matchAll(TAG_CLOSE)].forEach((tag) => count(`<${tag[1]}`, -1));

  return found;
}

function skewOf(edit: Edit): Map<string, number> {
  const skew = balanceOf(edit.added);
  balanceOf(edit.removed).forEach((value, key) => skew.set(key, (skew.get(key) ?? 0) - value));

  return new Map([...skew].filter(([, value]) => value !== 0));
}

function unbalancedRuns(edits: Edit[]): [number, number][] {
  const pairs: [number, number][] = [];
  const open = new Map<string, { first: number; total: Map<string, number> }>();

  edits.forEach((edit, at) => {
    const skew = skewOf(edit);
    if (skew.size === 0) {
      return;
    }
    const run = open.get(edit.path) ?? { first: at, total: new Map<string, number>() };
    skew.forEach((value, key) => run.total.set(key, (run.total.get(key) ?? 0) + value));
    at !== run.first && pairs.push([run.first, at]);
    [...run.total.values()].some(Boolean) ? open.set(edit.path, run) : open.delete(edit.path);
  });

  return pairs;
}

export function linkedPairs(edits: Edit[]): [number, number][] {
  const byName = edits.flatMap((of, i) => edits.flatMap((other, j): [number, number][] => (i !== j && needs(of, other) ? [[i, j]] : [])));

  return [...byName, ...unbalancedRuns(edits)];
}
