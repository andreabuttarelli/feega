import { describe, expect, it, vi } from 'vitest';

vi.mock('node:module', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:module')>();
  const missing = Object.assign(new Error("Cannot find module '@astrojs/compiler/sync'"), { code: 'MODULE_NOT_FOUND' });

  return {
    ...original,
    createRequire: (url: string) => {
      const real = original.createRequire(url);
      const guarded = ((id: string) => {
        if (id === '@astrojs/compiler/sync') {
          throw missing;
        }

        return real(id);
      }) as NodeJS.Require;

      return Object.assign(guarded, real);
    }
  };
});

const { injectSource } = await import('./inject.ts');

const tagsOf = (code: string) => [...code.matchAll(/<(\w+)[^>]*data-feega-src="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`);

describe('Astro 7 (only @astrojs/compiler-rs installed)', () => {
  it('tags the elements of a page', () => {
    const code = `---\nconst t = 'Hello';\n---\n<html><body><main><h1>{t}</h1></main></body></html>\n`;

    const out = injectSource(code, 'src/pages/index.astro')!;

    expect(tagsOf(out)).toEqual(['body src/pages/index.astro:4:7', 'main src/pages/index.astro:4:13', 'h1 src/pages/index.astro:4:19']);
  });

  it('skips components and the front matter, reaches elements inside maps', () => {
    const code = `---\nimport Card from './Card.astro';\nconst items = ['a'];\n---\n<main>\n  <Card><li>one</li></Card>\n  {items.map((i) => <p>{i}</p>)}\n</main>\n<style>\n  p { color: red }\n</style>\n`;

    const out = injectSource(code, 'src/pages/list.astro')!;

    expect(tagsOf(out)).toEqual(['main src/pages/list.astro:5:1', 'li src/pages/list.astro:6:9', 'p src/pages/list.astro:7:21']);
    expect(out).toContain('<Card>');
  });

  it('stamps start tags after multibyte and astral characters', () => {
    const code = ['---', '---', '<main>', '  <p>Café · €14 — 🙂 ok</p>', '  <footer>Fine</footer>', '</main>', ''].join('\n');

    const out = injectSource(code, 'p.astro')!;

    expect(tagsOf(out)).toEqual(['main p.astro:3:1', 'p p.astro:4:3', 'footer p.astro:5:3']);
    expect(out.replace(/ data-feega-src="[^"]*"/g, '')).toBe(code);
  });
});
