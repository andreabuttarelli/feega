import { compile as svelte } from 'svelte/compiler';
import { compile as tailwind } from 'tailwindcss';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { renderFrame, type Tools } from './render-frame';

const tools: Tools = {
  typescript: async () => ts,
  svelte: async () => svelte,
  tailwind: async () => ({ compile: tailwind, stylesheet: '@tailwind utilities;' }),
  runtime: async (kind) => `/*runtime:${kind}*/`
};

const render = (file: string, files: Record<string, string>) => renderFrame(file, async (path) => files[path] ?? null, tools);

const FRAME = '.feega/boards/posters/one';

describe('renderFrame', () => {
  it('links a React frame with a project component and a CSS module', async () => {
    const result = await render(`${FRAME}.tsx`, {
      [`${FRAME}.tsx`]: `import Card from '../../../src/Card';\nimport css from './one.module.css';\nexport default () => <Card title={css.big} />;`,
      [`${FRAME.replace('one', 'one.module.css')}`]: '.big { color: red }',
      'src/Card.tsx': 'export default ({ title }: { title: string }) => <h1>{title}</h1>;'
    });

    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.document).toContain("default-src 'none'");
    expect(result.ok && result.document).toContain('.big_');
    expect(result.ok && result.document).toContain('runtime:react');
  });

  it('marks a stylesheet as a module so its default import is the class map', async () => {
    const result = await render(`${FRAME}.tsx`, { [`${FRAME}.tsx`]: `import css from './a.module.css';\nexport default () => <div className={css.x} />;`, '.feega/boards/posters/a.module.css': '.x { color: red }' });

    expect(result.ok && result.document).toContain('exports.__esModule = true');
  });

  it('keeps a Tailwind theme variable that only a style attribute reads', async () => {
    const result = await render(`${FRAME}.tsx`, {
      [`${FRAME}.tsx`]: `export default () => <div style={{ fontFamily: 'var(--font-display)' }} />;`,
      'src/main.tsx': "import './index.css';",
      'src/index.css': '@theme { --font-display: Georgia; }\n@import "tailwindcss";'
    });

    expect(result.ok && result.document).toContain('--font-display: Georgia');
  });

  it('links a Svelte frame', async () => {
    const result = await render(`${FRAME}.svelte`, { [`${FRAME}.svelte`]: `<script>\n  let { n = 2 } = $props();\n</script>\n<div>{n}</div>` });

    expect(result.ok && result.document).toContain('runtime:svelte');
  });

  it.each([
    ['an unknown package', `import x from 'framer-motion';\nexport default () => <div>{x}</div>;`, 'framer-motion'],
    ['a missing project file', `import x from './gone';\nexport default () => <div>{x}</div>;`, './gone'],
    ['a public asset', 'export default () => <img src="/logo.png" />;', 'asset'],
    ['a network call', `export default () => { fetch('/api'); return <div />; };`, 'network'],
    ['leaving the page', `export default () => { window.location = 'https://x.test' as never; return <div />; };`, 'network']
  ])('cannot draw %s', async (_name, code, reason) => {
    const result = await render(`${FRAME}.tsx`, { [`${FRAME}.tsx`]: code });

    expect(result).toEqual({ ok: false, reason: expect.stringContaining(reason) });
  });

  it('keeps a script that closes its own tag inside the script', async () => {
    const result = await render(`${FRAME}.tsx`, { [`${FRAME}.tsx`]: `export default () => <div>{'</script><b>'}</div>;` });

    expect(result.ok && result.document).not.toContain('</script><b>');
  });
});
