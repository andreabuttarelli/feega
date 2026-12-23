import { describe, expect, it } from 'vitest';
import { designSystem } from './fixtures';
import { Framework, planImport } from './import-plan';
import { Styling } from './emit-style';
import { parseLinks } from './links';
import { importPath } from './safe';
import type { FigmaFile, FigmaNode } from './figma-file';
import { Proposal } from './match';

const HOSTILE_NAME = `"><script>alert(1)</script>'); process.exit(1);//`;
const HOSTILE_TEXT = '</style><script>alert(1)</script>{@html x}${y}` ';
const HOSTILE_FONT = 'Inter;}body{background:url(https://evil.test/x)}';
const HOSTILE_OPTION = 'x"] {} body { background: red } /*';

function hostile(): FigmaFile {
  const file = designSystem();
  const walk = (node: FigmaNode) => {
    node.name = node.name.replace('Button', HOSTILE_NAME);
    if (node.type === 'TEXT') {
      node.characters = HOSTILE_TEXT;
      node.style = { ...node.style, fontFamily: HOSTILE_FONT };
    }
    node.children?.forEach(walk);
  };
  walk(file.document);
  const set = file.document.children![0]!.children![0]!;
  set.componentPropertyDefinitions!.Variant!.variantOptions = ['Primary', HOSTILE_OPTION];
  set.children![1]!.name = `Variant=${HOSTILE_OPTION}, State=Default`;

  return file;
}

const emitted = (framework: Framework, styling: Styling) =>
  planImport({ file: hostile(), tokens: [], existing: [], links: {}, framework, styling, directory: 'src/components' }).files;

describe('values from the file never reach code unescaped', () => {
  for (const framework of [Framework.React, Framework.Svelte]) {
    for (const styling of [Styling.ScopedCss, Styling.Tailwind]) {
      it(`${framework} with ${styling}`, () => {
        const files = emitted(framework, styling);
        const all = files.map((file) => file.content).join('\n');

        expect(files.every((file) => /^src\/components\/[A-Za-z0-9-]+\.(tsx|svelte|css)$/.test(file.path))).toBe(true);
        expect(all).not.toContain('alert(1)');
        expect(all).not.toContain('exit(1)');
        expect(all.split('</style>').length - 1).toBeLessThanOrEqual(files.length);
        expect(all.split('</script>').length - 1).toBeLessThanOrEqual(files.length);
        expect(all).not.toMatch(/<script>/i);
        expect(all).not.toContain('evil.test');
        expect(all).not.toMatch(/url\(/);
        expect(all).not.toContain('{@html');
        expect(all).not.toContain('body {');
        expect(all).not.toContain(' ');
      });
    }
  }

  it('a link file with a traversing path or a bad export name is dropped', () => {
    const text = JSON.stringify({ version: 1, links: { a: { name: 'Button', path: '../../etc/passwd', named: true }, b: { name: "x'); evil(); ('", path: './Button', named: true }, c: { name: 'Button', path: '@/components/Button', named: true } } });

    expect(Object.keys(parseLinks(text))).toEqual(['c']);
  });

  it('import paths accept project aliases and relative files only', () => {
    expect(importPath('@/components/Button')).not.toBeNull();
    expect(importPath('./Button.svelte')).not.toBeNull();
    expect(importPath('./Button.js')).toBeNull();
    expect(importPath('https://evil.test/x')).toBeNull();
    expect(importPath('./a b')).toBeNull();
  });

  it('a hostile name still links by role only when the project has that role', () => {
    const plan = planImport({ file: hostile(), tokens: [], existing: [{ name: 'Button', path: '@/components/Button', named: true }], links: {}, framework: Framework.React, styling: Styling.ScopedCss, directory: 'src' });

    expect(plan.matches.filter((match) => match.action === Proposal.Link)).toHaveLength(0);
  });
});
