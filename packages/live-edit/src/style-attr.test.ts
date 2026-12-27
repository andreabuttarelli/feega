import { describe, expect, it } from 'vitest';
import { styleAttr } from './style-attr';

const FILE = 'src/Card.svelte';
const at = (line: number) => ({ file: FILE, line, col: 3 });
const readOf = (text: string) => async () => text;
const SOURCE = `<div>
  <h1 class="title">Hi</h1>
  <p style="color: red; margin: 0">Text</p>
  <span style={dynamic}>x</span>
</div>
`;

const JS_PAGE = '<main>\n  <h1>Hi</h1>\n</main>\n';

const changed = (after: string) => after.split('\n').filter((l, i) => l !== SOURCE.split('\n')[i]);

describe('styleAttr', () => {
  it('adds a style attribute with the declarations', async () => {
    const out = await styleAttr(readOf(SOURCE), at(2), { 'font-weight': '700' });

    expect(out.ok && changed(out.change.after)).toEqual(['  <h1 class="title" style="font-weight: 700">Hi</h1>']);
  });

  it('replaces the same property and keeps the others', async () => {
    const out = await styleAttr(readOf(SOURCE), at(3), { color: '#0078d4', 'font-size': '20px' });

    expect(out.ok && changed(out.change.after)).toEqual(['  <p style="color: #0078d4; margin: 0; font-size: 20px">Text</p>']);
  });

  it('refuses a style that is an expression', async () => {
    const out = await styleAttr(readOf(SOURCE), at(4), { color: 'red' });

    expect(out.ok).toBe(false);
  });

  it('in JSX writes a style object', async () => {
    const out = await styleAttr(readOf('<h1 className="t">Hi</h1>\n'), { file: 'src/A.tsx', line: 1, col: 1 }, { 'font-weight': '700', 'padding-top': '8px' });

    expect(out.ok && out.change.after).toBe(`<h1 className="t" style={{ fontWeight: '700', paddingTop: '8px' }}>Hi</h1>\n`);
  });

  it('keeps the numbers of a JSX style object when it adds a declaration', async () => {
    const page = '<main>\n  <p style={{ margin: 0, padding: 96 }}>Hi</p>\n</main>\n';
    const out = await styleAttr(async () => page, { file: 'src/Card.tsx', line: 2, col: 3 }, { color: '#fff' });

    expect(out.ok && out.change.after).toContain("<p style={{ margin: 0, padding: 96, color: '#fff' }}>");
  });

  it('an empty value removes the declaration, and the attribute when nothing is left', async () => {
    const once = await styleAttr(readOf(SOURCE), at(3), { color: '' });
    const twice = await styleAttr(readOf(once.ok ? once.change.after : ''), at(3), { margin: '' });

    expect(once.ok && once.change.after).toContain('<p style="margin: 0">Text</p>');
    expect(twice.ok && twice.change.after).toContain('<p>Text</p>');
  });

  it('edits a single-quoted style and keeps its quotes', async () => {
    const page = `<p style='font-family: "Inter"; color: red'>Text</p>\n`;
    const out = await styleAttr(readOf(page), { file: FILE, line: 1, col: 1 }, { color: 'blue' });

    expect(out.ok && out.change.after).toBe(`<p style='font-family: "Inter"; color: blue'>Text</p>\n`);
  });

  it.each([
    [`<p style='color: red'>Text</p>`, `'Inter'`, `<p style='color: red; font-family: "Inter"'>Text</p>`],
    [`<p style="color: red">Text</p>`, `"Inter"`, `<p style="color: red; font-family: 'Inter'">Text</p>`],
    [`<p>Text</p>`, `"Inter"`, `<p style="font-family: 'Inter'">Text</p>`]
  ])('keeps %s valid when the value %s has quotes', async (page, family, expected) => {
    const out = await styleAttr(readOf(page), { file: 'page.html', line: 1, col: 1 }, { 'font-family': family });

    expect(out.ok && out.change.after).toBe(expected);
  });

  it('writes a JSX style object in a .js page', async () => {
    const out = await styleAttr(readOf(JS_PAGE), { file: 'src/app/page.js', line: 2, col: 3 }, { 'padding-top': '20px' });

    expect(out.ok && out.change.after).toContain("<h1 style={{ paddingTop: '20px' }}>");
  });
});
