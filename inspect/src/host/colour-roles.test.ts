import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LiveProp } from '@feega/live-edit/live-fields';
import { ROWS } from '../webview/controls';
import { fileEdits } from './file-edits';

const TAILWIND = JSON.stringify({ devDependencies: { tailwindcss: '^3.4.0' }, dependencies: { react: '^18.0.0' } });
const PLAIN = JSON.stringify({ dependencies: { react: '^18.0.0' } });
const RED = '#ff0000';

function project(manifest: string, jsx: string, css = '') {
  const root = mkdtempSync(join(tmpdir(), 'feega-colour-roles-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), manifest);
  writeFileSync(join(root, 'src/Page.jsx'), `export const Page = () => (\n  ${jsx}\n);\n`);
  css && writeFileSync(join(root, 'src/page.css'), css);

  return root;
}

const classesOf = (root: string) => (readFileSync(join(root, 'src/Page.jsx'), 'utf8').match(/className="([^"]*)"/)?.[1] ?? '').split(/\s+/);

const write = (root: string, rowName: string, css: Record<string, string>, extra = {}) => {
  const change = ROWS.find((row) => row.name === rowName)!.change(RED);

  return fileEdits(root).edit({ at: 'src/Page.jsx:2:3', ...change, css, ...extra } as Parameters<ReturnType<typeof fileEdits>['edit']>[0]);
};

describe('tailwind: each colour writes only its own class', () => {
  const BOX = '<div className="bg-blue-500 text-white border-2 border-red-500 text-lg">x</div>';

  it('text colour over a coloured box leaves the background and the border alone', async () => {
    const root = project(TAILWIND, BOX);
    await write(root, 'color', { color: RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['bg-blue-500', 'border-2', 'border-red-500', 'text-lg']));
    expect(classesOf(root)).not.toContain('text-white');
    expect(classesOf(root).filter((one) => one.startsWith('text-') && one !== 'text-lg')).toHaveLength(1);
  });

  it('background leaves the text colour, the size and the border alone', async () => {
    const root = project(TAILWIND, BOX);
    await write(root, 'fill', { 'background-color': RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['text-white', 'text-lg', 'border-2', 'border-red-500']));
    expect(classesOf(root)).not.toContain('bg-blue-500');
  });

  it('border colour leaves the text colour and the background alone', async () => {
    const root = project(TAILWIND, BOX);
    await write(root, 'border-color', { 'border-color': RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['bg-blue-500', 'text-white', 'text-lg', 'border-2']));
  });

  it('a gradient text keeps its gradient and its clip when the colour is written', async () => {
    const root = project(TAILWIND, '<h1 className="bg-gradient-to-r from-red-500 to-blue-500 bg-clip-text text-transparent">x</h1>');
    await write(root, 'color', { color: RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['bg-gradient-to-r', 'from-red-500', 'to-blue-500', 'bg-clip-text']));
    expect(classesOf(root)).not.toContain('text-transparent');
  });

  it('an icon coloured by currentColor changes its text colour, not its fill or stroke', async () => {
    const root = project(TAILWIND, '<svg className="h-4 w-4 text-gray-500 fill-current stroke-current" />');
    await write(root, 'icon-colour', { color: RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['h-4', 'w-4', 'fill-current', 'stroke-current']));
    expect(classesOf(root)).not.toContain('text-gray-500');
  });

  it('a button that inherits its colour gets a text colour and keeps its background', async () => {
    const root = project(TAILWIND, '<button className="px-4 bg-blue-500">x</button>');
    await write(root, 'color', { color: RED });

    expect(classesOf(root)).toEqual(expect.arrayContaining(['px-4', 'bg-blue-500']));
    expect(classesOf(root).filter((one) => one.startsWith('text-'))).toHaveLength(1);
  });
});

describe('plain css: each colour writes only its own declaration', () => {
  const SHEET = '.card {\n  color: white;\n  background-color: blue;\n  border-color: green;\n}\n';
  const CARD = '<div className="card">x</div>';

  it.each([
    ['color', 'color', 'color: white', 'color: #ff0000'],
    ['fill', 'background-color', 'background-color: blue', 'background-color: #ff0000'],
    ['border-color', 'border-color', 'border-color: green', 'border-color: #ff0000']
  ])('%s changes %s and the other two stay', async (row, property, was, now) => {
    const root = project(PLAIN, CARD, SHEET);
    await write(root, row, { [property]: RED }, { cls: { name: 'card', file: 'src/page.css' } });
    const sheet = readFileSync(join(root, 'src/page.css'), 'utf8');

    expect(sheet).toContain(now);
    expect(sheet).not.toContain(was);
    expect(sheet.match(/:/g)).toHaveLength(3);
  });

  it('each row names the prop of its own colour', () => {
    expect(ROWS.find((row) => row.name === 'color')!.change(RED).prop).toBe(LiveProp.Color);
    expect(ROWS.find((row) => row.name === 'fill')!.change(RED).prop).toBe(LiveProp.Fill);
    expect(ROWS.find((row) => row.name === 'border-color')!.change(RED).prop).toBe(LiveProp.Class);
  });
});
