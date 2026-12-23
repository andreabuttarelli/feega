import { describe, expect, it } from 'vitest';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { withDesign } from './design-files';

const look = { ...looksFor('a site for my night train company, Nocturne', 0)[0], display: 'Fraunces', body: 'DM Sans', displayWeight: 600, radius: 12 };

const base = (sheet: string) => ({ 'package.json': JSON.stringify({ name: 'x', dependencies: { react: '^19.0.0' } }), [sheet]: 'html, body { margin: 0; }\n' });

describe('withDesign', () => {
  it('writes shadcn names in a React project', () => {
    const files = withDesign(Stack.ReactVite, look, base('src/index.css'));

    expect(files['src/index.css']).toContain('--background: #ffffff;');
    expect(files['src/index.css']).toContain('--primary:');
    expect(files['src/index.css']).toContain('--radius: 0.75rem;');
  });

  it('writes the plain token names outside React', () => {
    const files = withDesign(Stack.Astro, look, base('src/styles/global.css'));

    expect(files['src/styles/global.css']).toContain('--color-page: #ffffff;');
    expect(files['src/styles/global.css']).toContain('--radius: 12px;');
    expect(files['src/styles/global.css']).not.toContain('--background');
  });

  it('names both fonts as tokens and loads them from the project', () => {
    const files = withDesign(Stack.Next, look, base('app/globals.css'));
    const sheet = files['app/globals.css'];
    const dependencies = JSON.parse(files['package.json']).dependencies;

    expect(sheet).toContain("--font-display: 'Fraunces', serif;");
    expect(sheet).toContain("--font-body: 'DM Sans', sans-serif;");
    expect(sheet).toContain("@import '@fontsource/fraunces/600.css';");
    expect(sheet).toContain("@import '@fontsource/dm-sans/400.css';");
    expect(dependencies['@fontsource/fraunces']).toBeDefined();
    expect(dependencies['@fontsource/dm-sans']).toBeDefined();
    expect(dependencies.react).toBe('^19.0.0');
  });

  it('puts every import before the rules', () => {
    const sheet = withDesign(Stack.Next, look, base('app/globals.css'))['app/globals.css'];

    expect(sheet.lastIndexOf('@import')).toBeLessThan(sheet.indexOf(':root'));
  });

  it('keeps the original rules of the stylesheet', () => {
    expect(withDesign(Stack.Next, look, base('app/globals.css'))['app/globals.css']).toContain('html, body { margin: 0; }');
  });

  it('snaps the display weight to one the font has', () => {
    const heavy = withDesign(Stack.Next, { ...look, display: 'Archivo Black', body: 'Archivo Black', displayWeight: 800 }, base('app/globals.css'))['app/globals.css'];

    expect(heavy).toContain("@import '@fontsource/archivo-black/400.css';");
    expect(heavy).toContain('font-weight: 400;');
  });
});
