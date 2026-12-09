import { describe, expect, it } from 'vitest';
import { importedImage, importedImageWrite } from './image-import';

const reading = (files: Record<string, string>) => async (path: string) => files[path] ?? null;

const KIT_LIB = ['$', 'lib'].join('');
const NEXT = `import Image from 'next/image';\nimport hero from './hero.jpg';\n\nexport const A = () => <Image src={hero} alt="Hero" />;\n`;
const NEXT_AT = { file: 'a.tsx', line: 4, col: 24 };

describe('importedImage', () => {
  it('finds the file a next/image src imports', async () => {
    expect(await importedImage(reading({ 'a.tsx': NEXT }), NEXT_AT)).toEqual({ binding: 'hero', specifier: './hero.jpg' });
  });

  it('finds an astro:assets import in the frontmatter', async () => {
    const source = `---\nimport { Image } from 'astro:assets';\nimport hero from '../assets/hero.png';\n---\n<Image src={hero} alt="" />\n`;
    expect(await importedImage(reading({ 'a.astro': source }), { file: 'a.astro', line: 5, col: 1 })).toEqual({ binding: 'hero', specifier: '../assets/hero.png' });
  });

  it('finds a quoted Vue binding to an asset import', async () => {
    const source = `<script setup>\nimport hero from '@/assets/hero.webp';\n</script>\n<template>\n  <NuxtImg :src="hero" />\n</template>\n`;
    expect(await importedImage(reading({ 'a.vue': source }), { file: 'a.vue', line: 5, col: 3 })).toEqual({ binding: 'hero', specifier: '@/assets/hero.webp' });
  });

  it('keeps the enhanced query of a SvelteKit import', async () => {
    const source = `<script>\n  import hero from '${KIT_LIB}/hero.jpg?enhanced';\n</script>\n<enhanced:img src={hero} alt="" />\n`;
    expect(await importedImage(reading({ 'a.svelte': source }), { file: 'a.svelte', line: 4, col: 1 })).toEqual({ binding: 'hero', specifier: `${KIT_LIB}/hero.jpg?enhanced` });
  });

  it('ignores a literal src', async () => {
    expect(await importedImage(reading({ 'a.tsx': '<Image src="/a.jpg" alt="" />\n' }), { file: 'a.tsx', line: 1, col: 1 })).toBeNull();
  });

  it('ignores a binding that is not an image import', async () => {
    const source = `import hero from './hero';\nconst a = <Image src={hero} />;\n`;
    expect(await importedImage(reading({ 'a.tsx': source }), { file: 'a.tsx', line: 2, col: 11 })).toBeNull();
  });
});

describe('importedImageWrite', () => {
  it('points the import at the new file', async () => {
    const out = await importedImageWrite(reading({ 'a.tsx': NEXT }), NEXT_AT, './hero-2.png');
    expect(out.ok && out.change.after).toBe(NEXT.replace('./hero.jpg', './hero-2.png'));
  });

  it('keeps the query of the old specifier', async () => {
    const source = `<script>\n  import hero from '${KIT_LIB}/hero.jpg?enhanced';\n</script>\n<enhanced:img src={hero} alt="" />\n`;
    const out = await importedImageWrite(reading({ 'a.svelte': source }), { file: 'a.svelte', line: 4, col: 1 }, `${KIT_LIB}/team.png`);
    expect(out.ok && out.change.after).toContain(`from '${KIT_LIB}/team.png?enhanced'`);
  });

  it('refuses an element whose src is not an imported image', async () => {
    const out = await importedImageWrite(reading({ 'a.tsx': '<Image src="/a.jpg" alt="" />\n' }), { file: 'a.tsx', line: 1, col: 1 }, './b.png');
    expect(out.ok).toBe(false);
  });
});
