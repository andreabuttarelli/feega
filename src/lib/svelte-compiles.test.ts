import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { describe, expect, it } from 'vitest';

const ROOTS = ['packages/cms-ui', 'src', 'inspect/src/webview'];
const SKIPPED_DIRS = new Set(['node_modules', '.svelte-kit', 'dist', '__shots']);

function svelteFilesIn(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (SKIPPED_DIRS.has(name)) {
      continue;
    }
    if (statSync(path).isDirectory()) {
      found.push(...svelteFilesIn(path));
      continue;
    }
    if (name.endsWith('.svelte')) {
      found.push(path);
    }
  }

  return found;
}

function compileFailure(source: string, filename: string): string | null {
  try {
    compile(source, { filename, generate: 'client' });
  } catch (error) {
    return (error as Error).message.split('\n')[0];
  }

  return null;
}

describe('svelte components', () => {
  it('reports an enum written in a component script', () => {
    const source = '<script lang="ts">\n  enum Problem { None = "" }\n</script>\n<p>{Problem.None}</p>';

    expect(compileFailure(source, 'Enum.svelte')).toMatch(/enum/i);
  });

  it('all compile', () => {
    const failures: string[] = [];
    for (const root of ROOTS) {
      for (const file of svelteFilesIn(join(process.cwd(), root))) {
        const failure = compileFailure(readFileSync(file, 'utf8'), file);
        if (failure) {
          failures.push(`${file}: ${failure}`);
        }
      }
    }

    expect(failures).toEqual([]);
  });
});
