import { closeOf, literalAt, propOf, quoted, rawOf, skipString, stringOf } from './object-literal';

export enum Shape {
  Constant = 'constant',
  Property = 'property',
  Template = 'template',
  Computed = 'computed'
}

export enum Write {
  Replace = 'replace',
  None = 'none'
}

export const SHAPES: Record<Shape, { write: Write }> = {
  [Shape.Constant]: { write: Write.Replace },
  [Shape.Property]: { write: Write.Replace },
  [Shape.Template]: { write: Write.None },
  [Shape.Computed]: { write: Write.None }
};

export const editable = (shape: Shape): boolean => SHAPES[shape].write !== Write.None;

export type Place = { file: string; line: number | null };

export type Located = { file: string; line: number; start: number; end: number; quote: string; value: string };

export type Traced = { shape: Shape; located: Located | null; place: Place };

export type Source = { path: string; text: string };

export type Files = { paths: string[]; read: (path: string) => string };

const NAME = '[A-Za-z_$][\\w$]*';
const IDENTIFIER = new RegExp(`^${NAME}$`);
const MEMBERS = new RegExp(`^${NAME}(?:\\.${NAME}|\\['[^']*'\\]|\\["[^"]*"\\])+$`);
const STEP = new RegExp(`(${NAME})|\\['([^']*)'\\]|\\["([^"]*)"\\]`, 'g');
const IMPORT = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;
const AFTER_VALUE = /^[ \t]*(?:$|[;,})\n]|as\s|satisfies\s)/;

const ALIASES: [string, string[]][] = [
  ['$lib/', ['src/lib/', 'lib/']],
  ['@/', ['src/', '']],
  ['~/', ['src/', '']],
  ['#/', ['src/']]
];

const EXTENSIONS = ['', '.ts', '.js', '.mjs', '.tsx', '.jsx', '.svelte.ts', '.svelte.js', '/index.ts', '/index.js'];

export function shapeOf(expression: string): Shape {
  if (IDENTIFIER.test(expression)) {
    return Shape.Constant;
  }
  if (MEMBERS.test(expression)) {
    return Shape.Property;
  }

  return expression.startsWith('`') ? Shape.Template : Shape.Computed;
}

function unwrapped(expression: string): string {
  const text = expression.trim();

  return text.startsWith('{') && closeOf(text, 0) === text.length - 1 ? text.slice(1, -1).trim() : text;
}

export const lineOf = (text: string, at: number): number => text.slice(0, at).split('\n').length;

const escaped = (name: string) => name.replace(/[$]/g, '\\$&');

const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

function joined(base: string, spec: string): string {
  const out: string[] = [];
  for (const part of `${base}${spec}`.split('/')) {
    part === '..' ? out.pop() : part !== '.' && out.push(part);
  }

  return out.join('/');
}

function candidates(spec: string, from: string): string[] {
  const alias = ALIASES.find(([prefix]) => spec.startsWith(prefix));
  const roots = alias ? alias[1].map((root) => `${root}${spec.slice(alias[0].length)}`) : spec.startsWith('.') ? [joined(dirOf(from), spec)] : [];
  const stems = roots.flatMap((root) => [root, root.replace(/\.js$/, '')]);

  return stems.flatMap((stem) => EXTENSIONS.map((extension) => `${stem}${extension}`));
}

function moduleOf(spec: string, from: string, files: Files): string | null {
  return candidates(spec, from).find((path) => files.paths.includes(path)) ?? null;
}

function importedFrom(text: string, name: string): { spec: string; original: string } | null {
  for (const found of text.matchAll(IMPORT)) {
    for (const part of found[1].split(',')) {
      const [original, local = original] = part.replace(/^\s*type\s+/, '').trim().split(/\s+as\s+/);
      if (local.trim() === name) {
        return { spec: found[2], original: original.trim() };
      }
    }
  }

  return null;
}

function declarationAt(text: string, name: string): number | null {
  const found = new RegExp(`(?:^|[\\s;])(?:export\\s+)?(?:const|let|var)\\s+${escaped(name)}\\s*(?::[^=\\n]+)?=\\s*`).exec(text);

  return found ? found.index + found[0].length : null;
}

function stepsOf(expression: string): string[] {
  return [...expression.matchAll(STEP)].map((found) => found[1] ?? found[2] ?? found[3]);
}

type Hit = { file: string; at: number };

function declared(name: string, source: Source, files: Files): Hit | null {
  const own = declarationAt(source.text, name);
  if (own !== null) {
    return { file: source.path, at: own };
  }
  const imported = importedFrom(source.text, name);
  const file = imported ? moduleOf(imported.spec, source.path, files) : null;
  const at = imported && file ? declarationAt(files.read(file), imported.original) : null;

  return file && at !== null ? { file, at } : null;
}

function literalEnd(text: string, at: number): number | null {
  const end = skipString(text, at);

  return AFTER_VALUE.test(text.slice(end)) ? end : null;
}

function walk(text: string, at: number, steps: string[]): { start: number; end: number } | null {
  let start = at;
  for (const [index, step] of steps.entries()) {
    const literal = text[start] === '{' ? literalAt(text, start) : null;
    const prop = literal && propOf(literal, step);
    if (!prop) {
      return null;
    }
    start = prop.valueStart;
    if (index === steps.length - 1) {
      return { start, end: prop.valueEnd };
    }
  }
  const end = /['"`]/.test(text[start]) ? literalEnd(text, start) : null;

  return end === null ? null : { start, end };
}

export function traceOf(expression: string, source: Source, tag: number | null, files: Files): Traced {
  const text = unwrapped(expression);
  const shape = shapeOf(text);
  const tagged: Place = { file: source.path, line: tag };
  if (!editable(shape)) {
    return { shape, located: null, place: tagged };
  }
  const [root, ...steps] = stepsOf(text);
  const hit = declared(root, source, files);
  if (!hit) {
    return { shape, located: null, place: tagged };
  }
  const body = hit.file === source.path ? source.text : files.read(hit.file);
  const span = walk(body, hit.at, steps);
  const place: Place = { file: hit.file, line: lineOf(body, span?.start ?? hit.at) };
  const value = span ? stringOf(body.slice(span.start, span.end)) : null;
  if (!span || value === null) {
    return { shape, located: null, place };
  }

  return { shape, place, located: { file: hit.file, line: place.line!, start: span.start, end: span.end, quote: body[span.start], value } };
}

export const replaced = (text: string, located: Located, value: string): string => text.slice(0, located.start) + quoted(value, located.quote) + text.slice(located.end);
