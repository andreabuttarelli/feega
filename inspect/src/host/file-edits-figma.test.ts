import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Place } from '@feega/plugin-api/protocol';
import { fileEdits } from './file-edits';

const LOGO = readFileSync(join(__dirname, 'figma-paste/logo.fixture.html'), 'utf8');
const PAGE = '<section class="hero">\n  <h1>Hi</h1>\n</section>\n';
const HEADING_AT = 'src/Page.svelte:2:3';

function app(deps: Record<string, string> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'figma-paste-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  writeFileSync(join(root, 'src/app.css'), '');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: deps }));
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  return { root, read };
}

describe('pasting Figma layers', () => {
  it('writes them after the selected element of a JSX file, with their rules in the global stylesheet', async () => {
    const { root, read } = app();
    writeFileSync(join(root, 'src/App.jsx'), 'export function App() {\n  return (\n    <main>\n      <h1>Hi</h1>\n    </main>\n  );\n}\n');
    const out = await fileEdits(root).figma('src/App.jsx:4:7', LOGO, Place.After);
    expect(out.ok).toBe(true);
    const page = read('src/App.jsx');
    expect(page.indexOf('<div className="frame-87">')).toBeGreaterThan(page.indexOf('</h1>'));
    expect(read('src/app.css')).toContain('.frame-87 {');
  });

  it('writes Tailwind classes in a Tailwind project', async () => {
    const { root, read } = app({ tailwindcss: '^4.0.0' });
    await fileEdits(root).figma(HEADING_AT, LOGO, Place.After);
    expect(read('src/Page.svelte')).toContain('<div class="relative w-[520px] max-w-full h-[520px] bg-[#ffffff] overflow-hidden">');
    expect(read('src/app.css')).toBe('');
  });

  it('puts the rules in the style block of a Vue component, even with no global stylesheet', async () => {
    const root = mkdtempSync(join(tmpdir(), 'figma-paste-vue-'));
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src/App.vue'), '<template>\n  <main>\n    <h1>Hi</h1>\n  </main>\n</template>\n\n<style scoped>\nh1 { color: red; }\n</style>\n');
    writeFileSync(join(root, 'package.json'), '{}');
    const out = await fileEdits(root).figma('src/App.vue:3:5', LOGO, Place.After);
    expect(out.ok).toBe(true);
    const app = readFileSync(join(root, 'src/App.vue'), 'utf8');
    expect(app).toContain('    <h1>Hi</h1>\n    <div class="frame-87">');
    expect(app).toMatch(/h1 \{ color: red; \}\n\n\/\* feega-figma-\d+ \*\/\n\.frame-87 \{[^]*\}\n<\/style>\n$/);
  });

  it('adds a style block to a Svelte component that has none', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).figma(HEADING_AT, LOGO, Place.After);
    expect(out.ok).toBe(true);
    expect(read('src/Page.svelte')).toMatch(/<\/section>\n\n<style>\n\/\* feega-figma-\d+ \*\/\n\.frame-87 \{[^]*\}\n<\/style>\n$/);
    expect(read('src/app.css')).toBe('');
  });

  it('puts the rules in the head of a plain HTML page', async () => {
    const root = mkdtempSync(join(tmpdir(), 'figma-paste-html-'));
    writeFileSync(join(root, 'index.html'), '<!doctype html>\n<html>\n  <head>\n    <title>Hi</title>\n  </head>\n  <body>\n    <h1>Hi</h1>\n  </body>\n</html>\n');
    writeFileSync(join(root, 'package.json'), '{}');
    const out = await fileEdits(root).figma('index.html:7:5', LOGO, Place.After);
    expect(out.ok).toBe(true);
    const page = readFileSync(join(root, 'index.html'), 'utf8');
    expect(page).toContain('    <h1>Hi</h1>\n    <div class="frame-87">');
    expect(page).toMatch(/<title>Hi<\/title>\n<style>\n\/\* feega-figma-\d+ \*\/\n\.frame-87 \{[^]*\}\n<\/style>\n  <\/head>/);
  });

  it('refuses, writing nothing, when the clipboard is not from Figma', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).figma(HEADING_AT, '<p>hi</p>', Place.After);
    expect(out.ok).toBe(false);
    expect(read('src/Page.svelte')).toBe(PAGE);
  });
});
