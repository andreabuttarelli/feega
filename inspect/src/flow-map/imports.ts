import type { ProjectFiles } from './files';
import { dirOf } from './framework';

const IMPORT = /\bfrom\s+['"]([^'"]+)['"]/g;
const COMPONENT = /\.(svelte|[jt]sx)$/;
const EXTENSIONS = ['', '.svelte', '/index.svelte', '.tsx', '.jsx', '/index.tsx', '/index.jsx'];
const ALIASES: [string, string][] = [['$lib/', 'src/lib/'], ['@/', 'src/'], ['@/', '']];
const DEPTH = 2;

function candidates(from: string, spec: string): string[] {
  const aliased = ALIASES.filter(([prefix]) => spec.startsWith(prefix)).map(([prefix, target]) => target + spec.slice(prefix.length));
  const bases = aliased.length > 0 ? aliased : spec.startsWith('.') ? [join(dirOf(from), spec)] : [];

  return bases.flatMap((base) => EXTENSIONS.map((extension) => base + extension));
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
        const hit = candidates(file, match[1]).find((one) => known.has(one) && COMPONENT.test(one));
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
