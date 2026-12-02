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

describe('Astro without @astrojs/compiler (Astro 7 ships a Rust compiler instead)', () => {
  it('leaves the page unmapped instead of failing every .astro load', () => {
    const code = `---\n---\n<main><h1>Hi</h1></main>\n`;

    expect(injectSource(code, 'src/pages/index.astro')).toBeNull();
  });

  it('still maps other files', () => {
    expect(injectSource('<div></div>', 'index.html')).toContain('data-feega-src');
  });
});
