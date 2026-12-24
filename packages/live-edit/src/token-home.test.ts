import { describe, expect, it } from 'vitest';
import { homeOf } from './token-home';
import { planImport } from './token-import';
import type { ReadFile } from './files';

const readerOf = (files: Record<string, string>): ReadFile => async (path) => files[path] ?? null;

const BRAND = [{ name: '--brand', value: '#ff5100' }];

describe('a project without a token stylesheet', () => {
  it('gets app.css imported by the layout in SvelteKit', async () => {
    const read = readerOf({ 'svelte.config.js': '', 'src/routes/+layout.svelte': '<script>\n  let { children } = $props();\n</script>\n\n{@render children()}\n' });
    const home = await homeOf(read);
    const out = await planImport([], BRAND, home);

    expect(out.skipped).toEqual([]);
    expect(out.changes.find((c) => c.path === 'src/app.css')).toMatchObject({ before: '', after: ':root {\n  --brand: #ff5100;\n}\n' });
    expect(out.changes.find((c) => c.path === 'src/routes/+layout.svelte')!.after).toContain("import '../app.css';");
  });

  it('makes a layout when SvelteKit has none', async () => {
    const out = await planImport([], BRAND, await homeOf(readerOf({ 'svelte.config.js': '' })));

    expect(out.changes.find((c) => c.path === 'src/routes/+layout.svelte')!.after).toContain("import '../app.css';");
  });

  it('gets globals.css next to the Next layout', async () => {
    const out = await planImport([], BRAND, await homeOf(readerOf({ 'src/app/layout.tsx': 'export default function L() {}\n' })));

    expect(out.changes.map((c) => c.path).sort()).toEqual(['src/app/globals.css', 'src/app/layout.tsx']);
    expect(out.changes.find((c) => c.path === 'src/app/layout.tsx')!.after.startsWith("import './globals.css';\n")).toBe(true);
  });

  it('gets index.css imported by the entry in Vite', async () => {
    const out = await planImport([], BRAND, await homeOf(readerOf({ 'src/main.tsx': "import App from './App';\n" })));

    expect(out.changes.find((c) => c.path === 'src/index.css')!.after).toContain('--brand: #ff5100;');
  });

  it('writes a named mode to its own block', async () => {
    const out = await planImport([], [...BRAND, { name: '--brand', value: '#aa3300', mode: 'Dark' }], await homeOf(readerOf({ 'src/main.ts': '' })));

    expect(out.changes.find((c) => c.path === 'src/index.css')!.after).toContain('.dark {\n  --brand: #aa3300;\n}');
  });

  it('keeps saying so when the framework is unknown', async () => {
    const out = await planImport([], BRAND, await homeOf(readerOf({})));

    expect(out.skipped[0].reason).toBe('no stylesheet with tokens');
  });
});
