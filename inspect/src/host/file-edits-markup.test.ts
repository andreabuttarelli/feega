import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OpKind, Place, type Op } from '@feega/plugin-api/protocol';
import { fileEdits } from './file-edits';

const PAGE = '<section class="hero">\n  <h1>Hi</h1>\n</section>\n';
const AT = 'src/Page.svelte:1:1';
const HEADING_AT = 'src/Page.svelte:2:3';
const BLOB = '<svg data-blob="1"></svg>';
const SHEET = { marker: 'feega-blobs', css: '/* feega-blobs */\n@keyframes blob-drift {}\n' };

function app(sheet: string | null = '') {
  const root = mkdtempSync(join(tmpdir(), 'markup-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/Page.svelte'), PAGE);
  if (sheet !== null) {
    writeFileSync(join(root, 'src/app.css'), sheet);
  }
  const read = (path: string) => readFileSync(join(root, path), 'utf8');
  return { root, read };
}

const markup = (extra: Partial<Extract<Op, { kind: OpKind.Markup }>> = {}): Op => ({ kind: OpKind.Markup, at: AT, place: Place.Child, markup: BLOB, ...extra });

describe('a markup operation writes plain elements', () => {
  it('adds the markup inside the element, with no component file and no import', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup()] }, '');
    expect(out.ok).toBe(true);
    expect(read('src/Page.svelte')).toContain(`  ${BLOB}\n</section>`);
    expect(read('src/Page.svelte')).not.toContain('import');
  });

  it('adds it after the element', async () => {
    const { root, read } = app();
    await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ at: HEADING_AT, place: Place.After })] }, '');
    const page = read('src/Page.svelte');
    expect(page.indexOf(BLOB)).toBeGreaterThan(page.indexOf('</h1>'));
  });

  it('replaces the content of the element and keeps its tag and attributes', async () => {
    const { root, read } = app();
    writeFileSync(join(root, 'src/Page.svelte'), '<main>\n  <svg class="mine" data-blob="1">\n    <path d="old" />\n  </svg>\n</main>\n');
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ at: 'src/Page.svelte:2:3', place: Place.Content, markup: '<path d="new" />\n<g />' })] }, '');
    expect(out.ok).toBe(true);
    expect(read('src/Page.svelte')).toBe('<main>\n  <svg class="mine" data-blob="1">\n    <path d="new" />\n    <g />\n  </svg>\n</main>\n');
  });

  it('refuses to fill content where there is no element', async () => {
    const { root, read } = app();
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ at: 'src/Page.svelte:9:1', place: Place.Content })] }, '');
    expect(out.ok).toBe(false);
    expect(read('src/Page.svelte')).toBe(PAGE);
  });

  it('refuses to fill an element that cannot hold content', async () => {
    const { root, read } = app();
    writeFileSync(join(root, 'src/Page.svelte'), '<main>\n  <svg />\n</main>\n');
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ at: 'src/Page.svelte:2:3', place: Place.Content })] }, '');
    expect(out.ok).toBe(false);
  });

  it('undoes in one step', async () => {
    const { root, read } = app();
    const edits = fileEdits(root);
    await edits.proposal({ label: 'Blob', ops: [markup()] }, '');
    await edits.undo();
    expect(read('src/Page.svelte')).toBe(PAGE);
  });
});

describe('a blob edit is one undoable step', () => {
  it('undoes attributes and content together, twice in a row', async () => {
    const { root, read } = app('');
    writeFileSync(join(root, 'src/Page.svelte'), '<main>\n  <svg data-blur="0">\n    <path />\n  </svg>\n</main>\n');
    const before = read('src/Page.svelte');
    const edits = fileEdits(root);
    const edit = (blur: string): Op[] => [
      { kind: OpKind.Attributes, at: 'src/Page.svelte:2:3', set: { 'data-blur': blur } },
      { kind: OpKind.Markup, at: 'src/Page.svelte:2:3', place: Place.Content, markup: `<path data-b="${blur}" />`, sheet: SHEET }
    ];
    await edits.proposal({ label: 'Blob', ops: edit('4') }, '');
    const middle = read('src/Page.svelte');
    await edits.proposal({ label: 'Blob', ops: edit('6') }, '');
    await edits.undo();
    expect(read('src/Page.svelte')).toBe(middle);
    await edits.undo();
    expect(read('src/Page.svelte')).toBe(before);
  });
});

describe('a markup operation can bring its stylesheet rules', () => {
  it('appends them to the global stylesheet once', async () => {
    const { root, read } = app('body { margin: 0; }\n');
    const edits = fileEdits(root);
    await edits.proposal({ label: 'Blob', ops: [markup({ sheet: SHEET })] }, '');
    await edits.proposal({ label: 'Blob', ops: [markup({ sheet: SHEET })] }, '');
    expect(read('src/app.css')).toBe(`body { margin: 0; }\n\n${SHEET.css}`);
  });

  it('refuses, writing nothing, when the project has no global stylesheet', async () => {
    const { root, read } = app(null);
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ sheet: SHEET })] }, '');
    expect(out.ok).toBe(false);
    expect(read('src/Page.svelte')).toBe(PAGE);
  });

  it('looks for the stylesheet under the app directory', async () => {
    const { root, read } = app(null);
    mkdirSync(join(root, 'apps/web/src'), { recursive: true });
    writeFileSync(join(root, 'apps/web/src/Page.svelte'), PAGE);
    writeFileSync(join(root, 'apps/web/src/app.css'), '');
    const out = await fileEdits(root).proposal({ label: 'Blob', ops: [markup({ at: 'apps/web/src/Page.svelte:1:1', sheet: SHEET })] }, 'apps/web');
    expect(out.ok).toBe(true);
    expect(read('apps/web/src/app.css')).toContain('@keyframes blob-drift');
  });
});
