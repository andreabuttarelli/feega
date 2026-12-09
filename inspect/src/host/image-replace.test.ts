import { describe, expect, it } from 'vitest';
import { imageReplace } from './image-replace';

const PNG = (() => {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  new DataView(bytes.buffer).setUint32(16, 1000);
  new DataView(bytes.buffer).setUint32(20, 500);
  return bytes;
})();

const world = (files: Record<string, string>, appDir = '') => ({
  read: async (path: string) => files[path] ?? null,
  exists: async (path: string) => path in files,
  appDir,
  imagesDir: `${appDir}public/images`
});

const NEXT = `import Image from 'next/image';\nimport hero from './hero.jpg';\n\nexport const A = () => <Image src={hero} alt="Hero" />;\n`;

describe('imageReplace', () => {
  it('writes the file next to the original and points the import at it', async () => {
    const out = await imageReplace(world({ 'src/Hero.tsx': NEXT, 'src/hero.jpg': 'x' }), { file: 'src/Hero.tsx', line: 4, col: 24 }, 'team.png', PNG);
    expect(out).toMatchObject({ ok: true });
    const paths = out.ok ? out.changes.map((c) => c.path) : [];
    expect(paths).toEqual(['src/team.png', 'src/Hero.tsx']);
    expect(out.ok && out.changes[1].after).toContain(`from './team.png'`);
    expect(out.ok && out.changes[0]).toMatchObject({ before: '', encoding: 'base64' });
  });

  it('rescales the explicit height of an imported image to the new aspect', async () => {
    const source = NEXT.replace('<Image src={hero} alt="Hero" />', '<Image src={hero} alt="Hero" width={800} height={600} />');
    const out = await imageReplace(world({ 'src/Hero.tsx': source }), { file: 'src/Hero.tsx', line: 4, col: 24 }, 'team.png', PNG);

    expect(out.ok && out.changes[1].after).toContain('width={800} height={400}');
  });

  it('never overwrites a file that exists', async () => {
    const out = await imageReplace(world({ 'src/Hero.tsx': NEXT, 'src/team.png': 'x' }), { file: 'src/Hero.tsx', line: 4, col: 24 }, 'team.png', PNG);
    expect(out.ok && out.changes[0].path).toBe('src/team-2.png');
    expect(out.ok && out.changes[1].after).toContain(`from './team-2.png'`);
  });

  it('resolves the @ alias to src of the app', async () => {
    const source = `import hero from '@/assets/hero.jpg';\nconst a = <Image src={hero} />;\n`;
    const out = await imageReplace(world({ 'web/src/a.tsx': source }, 'web/'), { file: 'web/src/a.tsx', line: 2, col: 11 }, 'new.png', PNG);
    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['web/src/assets/new.png', 'web/src/a.tsx']);
    expect(out.ok && out.changes[1].after).toContain(`'@/assets/new.png'`);
  });

  it('puts the file of a literal src in the public images folder and keeps the aspect', async () => {
    const source = `const a = <Image src="/images/a.jpg" width={800} height={600} alt="" />;\n`;
    const out = await imageReplace(world({ 'src/a.tsx': source }), { file: 'src/a.tsx', line: 1, col: 11 }, 'b.png', PNG);
    expect(out.ok && out.changes.map((c) => c.path)).toEqual(['public/images/b.png', 'src/a.tsx']);
    expect(out.ok && out.changes[1].after).toBe(`const a = <Image src="/images/b.png" width={800} height={400} alt="" />;\n`);
  });

  it('refuses a src that comes from data', async () => {
    const out = await imageReplace(world({ 'a.tsx': 'const a = <Image src={card.src} />;\n' }), { file: 'a.tsx', line: 1, col: 11 }, 'b.png', PNG);
    expect(out.ok).toBe(false);
  });

  it('refuses a file that is not an image', async () => {
    const out = await imageReplace(world({ 'a.tsx': NEXT }), { file: 'a.tsx', line: 4, col: 24 }, 'x.js', PNG);
    expect(out.ok).toBe(false);
  });
});
