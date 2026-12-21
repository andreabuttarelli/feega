import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { headTagsOf, rootHeadOf } from './head-links.ts';

const FONTS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap';

describe('headTagsOf', () => {
  it('keeps the stylesheet, preconnect and preload links of the head', () => {
    const html = `<head><title>x</title><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="${FONTS}" rel="stylesheet"><link rel="preload" href="/a.woff2" as="font"></head>`;

    expect(headTagsOf(html)).toEqual([
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      `<link href="${FONTS}" rel="stylesheet">`,
      '<link rel="preload" href="/a.woff2" as="font">'
    ]);
  });

  it('keeps inline style blocks and drops icons, scripts and metas', () => {
    const html = '<head><meta charset="utf-8"><link rel="icon" href="/f.ico"><style>@font-face{font-family:Brand;src:url(/b.woff2)}</style><script src="/x.js"></script></head>';

    expect(headTagsOf(html)).toEqual(['<style>@font-face{font-family:Brand;src:url(/b.woff2)}</style>']);
  });

  it('reads the links written as JSX in a layout and drops the ones bound to expressions', () => {
    const code = `<head><link rel="stylesheet" href="${FONTS}" /><link rel="stylesheet" href={url} /></head>`;

    expect(headTagsOf(code)).toEqual([`<link rel="stylesheet" href="${FONTS}" />`]);
  });

  it('drops the SvelteKit placeholders', () => {
    expect(headTagsOf('<link rel="stylesheet" href="%sveltekit.assets%/fonts.css" />\n%sveltekit.head%')).toEqual(['<link rel="stylesheet" href="/fonts.css" />']);
  });
});

describe('rootHeadOf', () => {
  const roots: string[] = [];
  const project = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), 'feega-head-'));
    roots.push(root);
    for (const [file, code] of Object.entries(files)) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), code);
    }
    return root;
  };
  const link = `<link rel="stylesheet" href="${FONTS}">`;

  afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

  it.each([
    ['Vite', 'index.html'],
    ['SvelteKit', 'src/app.html'],
    ['Astro', 'src/layouts/Layout.astro'],
    ['Next', 'app/layout.tsx'],
    ['Next in src', 'src/app/layout.tsx']
  ])('finds the head links of a %s project', (_name, file) => {
    expect(rootHeadOf(project({ [file]: `<html><head>${link}</head><body></body></html>` }))).toContain(link);
  });

  it('is empty for a project with no head to inherit', () => {
    expect(rootHeadOf(project({ 'package.json': '{}' }))).toBe('');
  });
});
