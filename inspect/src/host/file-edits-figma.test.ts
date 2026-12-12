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
  it('writes them after the selected element, with their rules in the global stylesheet', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).figma(HEADING_AT, LOGO, Place.After);
    expect(out.ok).toBe(true);
    const page = read('src/Page.svelte');
    expect(page.indexOf('<div class="frame-87">')).toBeGreaterThan(page.indexOf('</h1>'));
    expect(read('src/app.css')).toContain('.frame-87 {');
  });

  it('writes Tailwind classes in a Tailwind project', async () => {
    const { root, read } = app({ tailwindcss: '^4.0.0' });
    await fileEdits(root).figma(HEADING_AT, LOGO, Place.After);
    expect(read('src/Page.svelte')).toContain('<div class="relative w-[520px] h-[520px] bg-[#ffffff] overflow-hidden">');
    expect(read('src/app.css')).toBe('');
  });

  it('refuses, writing nothing, when the clipboard is not from Figma', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).figma(HEADING_AT, '<p>hi</p>', Place.After);
    expect(out.ok).toBe(false);
    expect(read('src/Page.svelte')).toBe(PAGE);
  });
});
