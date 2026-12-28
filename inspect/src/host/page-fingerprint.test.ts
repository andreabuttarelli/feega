import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fingerprintOf } from './page-fingerprint';

function project(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'feega-fp-'));
  const write = (more: Record<string, string>) => {
    for (const [name, text] of Object.entries(more)) {
      mkdirSync(dirname(join(root, name)), { recursive: true });
      writeFileSync(join(root, name), text);
    }
  };
  write(files);

  return { root, write };
}

const PAGE = "import { Hero } from './components/Hero';\nexport const Home = () => <Hero />;\n";
const HERO = "import './Hero.css';\nexport const Hero = () => <h1>Hi</h1>;\n";

describe('what an approval watches', () => {
  it('includes the stylesheet a component imports, two levels down', async () => {
    const { root, write } = project({ 'src/Home.tsx': PAGE, 'src/components/Hero.tsx': HERO, 'src/components/Hero.css': 'h1 { color: red }' });
    const before = await fingerprintOf(root)('src/Home.tsx');
    write({ 'src/components/Hero.css': 'h1 { color: blue }' });
    const after = await fingerprintOf(root)('src/Home.tsx');

    expect(Object.keys(before)).toContain('src/components/Hero.css');
    expect(after['src/components/Hero.css']).not.toBe(before['src/components/Hero.css']);
  });

  it('follows stylesheet imports and a css module imported with from', async () => {
    const { root } = project({
      'src/Home.tsx': "import s from './Home.module.css';\nexport const Home = () => <p className={s.a} />;\n",
      'src/Home.module.css': "@import './base.css';\n.a { color: red }",
      'src/base.css': 'p { margin: 0 }'
    });

    expect(Object.keys(await fingerprintOf(root)('src/Home.tsx')).sort()).toEqual(['src/Home.module.css', 'src/Home.tsx', 'src/base.css']);
  });

  it('marks a local import it cannot find so the page goes to review when it appears', async () => {
    const { root, write } = project({ 'src/Home.tsx': "import './missing.css';\nexport const Home = () => null;\n" });
    const before = await fingerprintOf(root)('src/Home.tsx');
    write({ 'src/missing.css': 'a{}' });
    const after = await fingerprintOf(root)('src/Home.tsx');

    expect(before).not.toEqual(after);
  });
});
