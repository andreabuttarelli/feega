import { existsSync, statSync } from 'node:fs';
import { dirname, join, normalize, relative, sep } from 'node:path';
import { UNRESOLVED, valueAt, type Lookup, type Resolved } from './expression-value';
import { textOf } from './project-text';
import { ALIASES } from './usages';
import type { Json } from '@feega/live-edit/prop-syntax';

const MAX_DEPTH = 5;
const SCRIPT_BLOCK = /<script\b[^>]*>([\s\S]*?)<\/script>/g;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;
const IMPORT = /import\s+(?:type\s+)?([^'";]+?)\s+from\s*['"]([^'"]+)['"]/g;
const DEFAULT_EXPORT = /export\s+default\s+/;
const CANDIDATES = ['', '.ts', '.js', '.mjs', '.json', '/index.ts', '/index.js'];
const JSON_FILE = /\.json$/;
const SCRIPTED = /\.(svelte|vue)$/;
const ASTRO = /\.astro$/;
const DEFAULT_NAME = 'default';
const NO_START = -1;
const DECLARATION = /(?:^|[\s;])(?:export\s+)?(?:const|let|var)\s+([\w$]+)\b\s*(?::[^=\n]+)?=(?!=)\s*/g;

export const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function scriptOf(file: string, text: string): string {
  if (SCRIPTED.test(file)) {
    return [...text.matchAll(SCRIPT_BLOCK)].map((match) => match[1]).join('\n');
  }

  return ASTRO.test(file) ? (FRONTMATTER.exec(text)?.[1] ?? '') : text;
}

export const importSpecs = (script: string): string[] => [...new Set([...script.matchAll(IMPORT)].map((match) => match[2]))];

type Binding = { spec: string; imported: string };

function bindingsOf(script: string): Map<string, Binding> {
  const bindings = new Map<string, Binding>();
  for (const [, clause, spec] of script.matchAll(IMPORT)) {
    const named = /\{([^}]*)\}/.exec(clause)?.[1] ?? '';
    const head = clause.replace(/\{[^}]*\}/, '').replace(/,/g, ' ').trim();
    if (head && !head.startsWith('*')) {
      bindings.set(head.split(/\s+/)[0], { spec, imported: DEFAULT_NAME });
    }
    for (const part of named.split(',').map((p) => p.trim()).filter(Boolean)) {
      const [imported, local = imported] = part.replace(/^type\s+/, '').split(/\s+as\s+/);
      bindings.set(local.trim(), { spec, imported: imported.trim() });
    }
  }

  return bindings;
}

export function moduleFile(root: string, from: string, spec: string): string | null {
  const alias = ALIASES.find((a) => spec.startsWith(a.prefix));
  const base = alias ? `${alias.target}${spec.slice(alias.prefix.length)}` : spec.startsWith('.') ? join(dirname(from), spec) : null;
  if (base === null) {
    return null;
  }
  const found = CANDIDATES.map((suffix) => normalize(`${base}${suffix}`)).find((path) => !relative(root, join(root, path)).startsWith('..') && existsSync(join(root, path)) && statSync(join(root, path)).isFile());

  return found ? found.split(sep).join('/') : null;
}

export class Scopes {
  private readonly looked = new Map<string, Promise<Lookup>>();
  private readonly values = new Map<string, Promise<Resolved>>();
  private readonly files = new Map<string, string | null>();
  private readonly starts = new Map<string, Map<string, number>>();

  constructor(private readonly root: string) {}

  lookup(file: string, text: string, depth: number, seen: string[]): Promise<Lookup> {
    const key = [file, depth, ...seen].join('\0');
    const known = this.looked.get(key);
    if (known) {
      return known;
    }
    const fresh = this.resolve(file, text, depth, seen);
    this.looked.set(key, fresh);

    return fresh;
  }

  private async resolve(file: string, text: string, depth: number, seen: string[]): Promise<Lookup> {
    const script = scriptOf(file, text);
    const bindings = bindingsOf(script);
    const imported = new Map<string, Resolved>();
    for (const [local, binding] of bindings) {
      imported.set(local, await this.importedValue(file, binding, depth, seen));
    }

    return this.scopeOf(file, script, imported);
  }

  private scopeOf(file: string, script: string, imported: Map<string, Resolved>): Lookup {
    const resolving = new Set<string>();
    const settled = new Map<string, Resolved>();
    const declared = (name: string): Resolved => {
      if (resolving.has(name)) {
        return UNRESOLVED;
      }
      const alone = resolving.size === 0;
      if (alone && settled.has(name)) {
        return settled.get(name)!;
      }
      const start = this.valueStart(file, script, name);

      if (start === NO_START) {
        return imported.get(name) ?? UNRESOLVED;
      }
      resolving.add(name);
      try {
        const value = valueAt(script, start, declared);
        if (alone) {
          settled.set(name, value);
        }

        return value;
      } finally {
        resolving.delete(name);
      }
    };

    return declared;
  }

  private importedValue(from: string, binding: Binding, depth: number, seen: string[]): Promise<Resolved> {
    const file = this.fileOf(from, binding.spec);
    if (file === null || depth >= MAX_DEPTH || seen.includes(file)) {
      return Promise.resolve(UNRESOLVED);
    }
    const key = [file, binding.imported, depth].join('\0');
    const known = this.values.get(key);
    if (known) {
      return known;
    }
    const fresh = this.valueOfFile(file, binding.imported, depth, seen);
    this.values.set(key, fresh);

    return fresh;
  }

  private async valueOfFile(file: string, imported: string, depth: number, seen: string[]): Promise<Resolved> {
    const text = await textOf(join(this.root, file));
    if (JSON_FILE.test(file)) {
      return this.jsonValue(text, imported);
    }
    const lookup = await this.lookup(file, text, depth + 1, [...seen, file]);
    if (imported !== DEFAULT_NAME) {
      return lookup(imported);
    }
    const start = DEFAULT_EXPORT.exec(text);

    return start ? valueAt(text, start.index + start[0].length, lookup) : UNRESOLVED;
  }

  private valueStart(file: string, script: string, name: string): number {
    let known = this.starts.get(file);
    if (!known) {
      known = new Map<string, number>();
      for (const match of script.matchAll(DECLARATION)) {
        known.has(match[1]) || known.set(match[1], match.index + match[0].length);
      }
      this.starts.set(file, known);
    }

    return known.get(name) ?? NO_START;
  }

  private fileOf(from: string, spec: string): string | null {
    const key = `${from}\0${spec}`;
    if (!this.files.has(key)) {
      this.files.set(key, moduleFile(this.root, from, spec));
    }

    return this.files.get(key)!;
  }

  private jsonValue(text: string, imported: string): Resolved {
    try {
      const parsed = JSON.parse(text) as Json;
      if (imported === DEFAULT_NAME) {
        return parsed;
      }

      return parsed !== null && typeof parsed === 'object' && imported in parsed ? ((parsed as Record<string, Json>)[imported] ?? UNRESOLVED) : UNRESOLVED;
    } catch {
      return UNRESOLVED;
    }
  }
}
