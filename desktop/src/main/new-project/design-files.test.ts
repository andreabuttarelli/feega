import { describe, expect, it } from 'vitest';
import { STACKS, Stack } from '../../../../cli/lib/scaffold/stacks';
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

  it('paints the chart bars with the spot colour of the look, as the preview does', () => {
    const spot = { ...look, palette: { ...look.palette, accent: '#112233', spot: '#aa5500' } };
    const react = withDesign(Stack.ReactVite, spot, base('src/index.css'));
    const plain = withDesign(Stack.Astro, spot, base('src/styles/global.css'));

    expect(react['src/index.css']).toContain('--chart-1: #aa5500;');
    expect(react['src/index.css']).toMatch(/\.pg-bar \{[^}]*var\(--chart-1\)/);
    expect(plain['src/styles/global.css']).toContain('--color-spot: #aa5500;');
    expect(plain['src/styles/global.css']).toMatch(/\.pg-bar \{[^}]*var\(--color-spot\)/);
  });

  it('sizes the headline by its longest word and never breaks inside one', () => {
    const long = { ...look, headline: 'Pappardelle fatte a mano ogni mattina' };
    const files = withDesign(Stack.ReactVite, long, base('src/index.css'));
    const sheet = files['src/index.css'];
    const page = Object.entries(files).find(([name, text]) => name.endsWith('.tsx') && text.includes('pg-headline'))![1];

    expect(page).toContain('pg-headline pg-w-7');
    expect(sheet).toContain('.pg-w-7 { --word-em: 7; }');
    expect(sheet).toMatch(/\.pg-headline \{[^}]*font-size: min\([^}]*var\(--word-em/);
    expect(sheet).not.toMatch(/\.pg-headline \{[^}]*overflow-wrap: anywhere/);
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

  it.each(Object.values(Stack))('writes the chosen sample as the first page in %s', (stack) => {
    const files = withDesign(stack, look, STACKS[stack].files({ slug: 'x', title: 'X' }));
    const page = files[STACKS[stack].page];

    expect(page).toContain(look.headline);
    expect(page).toContain(look.brand);
    expect(page).not.toContain('<h1>X</h1>');
  });

  it('splits the React page into small components', () => {
    const page = withDesign(Stack.ReactVite, look, STACKS[Stack.ReactVite].files({ slug: 'x', title: 'X' }))['src/App.tsx'];

    expect(page).toMatch(/function Hero\(\)/);
    expect(page).toContain('export default function App()');
  });

  it.each(Object.values(Stack))('passes the project checks in %s', (stack) => {
    const files = withDesign(stack, look, STACKS[stack].files({ slug: 'x', title: 'X' }));
    const names = Object.keys(files);

    ['AGENTS.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md'].forEach((name) => expect(names).toContain(name));
    expect(names.some((name) => /(public|static)\/llms\.txt$/.test(name))).toBe(true);
    expect(names.some((name) => /(public|static)\/robots\.txt$/.test(name))).toBe(true);
    expect(names.some((name) => /(public|static)\/sitemap\.xml$/.test(name))).toBe(true);
  });

  it('adds the description and share image where the head lives', () => {
    const html = withDesign(Stack.ReactVite, look, STACKS[Stack.ReactVite].files({ slug: 'x', title: 'X' }))['index.html'];
    const layout = withDesign(Stack.Next, look, STACKS[Stack.Next].files({ slug: 'x', title: 'X' }))['app/layout.tsx'];

    expect(html).toContain('name="description"');
    expect(html).toContain('og:image');
    expect(layout).toContain('openGraph');
  });
});
