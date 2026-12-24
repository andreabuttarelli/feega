import type { ProjectFiles } from './files';
import { dirOf } from './framework';

const IMPORT = /\bfrom\s+['"]([^'"]+)['"]/g;
const EXTENSIONS = ['', '.svelte', '/index.svelte'];
const ALIASES: [string, string][] = [['$lib/', 'src/lib/']];
const DEPTH = 2;

function candidates(from: string, spec: string): string[] {
  const alias = ALIASES.find(([prefix]) => spec.startsWith(prefix));
  const base = alias ? alias[1] + spec.slice(alias[0].length) : spec.startsWith('.') ? join(dirOf(from), spec) : null;

  return base === null ? [] : EXTENSIONS.map((extension) => base + extension);
}

function join(dir: string, spec: string): string {
  const out = dir === '.' ? [] : dir.split('/');
  for (const part of spec.split('/')) {
    part === '..' ? out.pop() : part !== '.' && out.push(part);
  }

  return out.join('/');
}

export function componentsOf(files: ProjectFiles, entry: string): string[] {
  const known = new Set(files.list);
  const found = new Set<string>();
  let layer = [entry];

  for (let depth = 0; depth < DEPTH; depth++) {
    const next: string[] = [];
    for (const file of layer) {
      for (const match of files.read(file).matchAll(IMPORT)) {
        const hit = candidates(file, match[1]).find((one) => known.has(one) && one.endsWith('.svelte'));
        if (hit && !found.has(hit) && hit !== entry) {
          found.add(hit);
          next.push(hit);
        }
      }
    }
    layer = next;
  }

  return [...found];
}
