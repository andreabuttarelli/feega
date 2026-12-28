import { describe, expect, it } from 'vitest';
import { scanUnlinkedScales } from './unlinked-scales';
import { planLink } from './unlinked-colours';

const tokens = {
  path: 'src/app.css',
  text: `:root {
  --spacing-4: 16px;
  --spacing-8: 32px;
  --radius: 0.5rem;
  --radius-sm: calc(var(--radius) - 4px);
  --height-control: 40px;
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.1);
}`
};

const page = (markup: string, style = '') => ({ path: 'src/Page.svelte', text: `${markup}\n<style>\n${style}\n</style>\n` });

const found = (files: { path: string; text: string }[]) =>
  scanUnlinkedScales(files, []).styles.flatMap((style) => style.occurrences.map((o) => `${o.literal} ${o.replacement}`));

describe('scanUnlinkedScales', () => {
  it('offers the nearest spacing token for an invented 17px', () => {
    expect(found([tokens, page('', '.a { padding: 17px; }')])).toEqual(['17px var(--spacing-4)']);
  });

  it('offers the token for a raw value equal to it, each side of a shorthand', () => {
    expect(found([tokens, page('', '.a { margin: 16px 32px; }')])).toEqual(['16px var(--spacing-4)', '32px var(--spacing-8)']);
  });

  it('resolves radius tokens built from var and calc', () => {
    expect(found([tokens, page('', '.a { border-radius: 5px; } .b { border-radius: 8px; }')]).sort()).toEqual(['5px var(--radius-sm)', '8px var(--radius)']);
  });

  it('measures heights and shadows', () => {
    const css = '.a { height: 41px; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12); }';
    expect(found([tokens, page('', css)]).sort()).toEqual(['0 1px 3px rgba(0, 0, 0, 0.12) var(--shadow-sm)', '41px var(--height-control)']);
  });

  it('writes Tailwind classes for arbitrary values', () => {
    expect(found([tokens, page('<div class="p-[17px] md:rounded-[8px] h-[41px]"></div>')]).sort()).toEqual(['17px p-4', '41px h-[var(--height-control)]', '8px rounded']);
  });

  it('counts in steps of a declared spacing base', () => {
    const base = { path: 'src/app.css', text: '@theme { --spacing: 4px; }' };
    expect(found([base, page('', '.a { gap: 17px; }')])).toEqual(['17px calc(var(--spacing) * 4)']);
  });

  it('leaves hairlines, pills, percentages, functions and far values alone', () => {
    const css = '.a { padding: 1px; border-radius: 9999px; height: 50%; margin: calc(100% - 17px); gap: 200px; height: 600px; }';
    expect(found([tokens, page('', css)])).toEqual([]);
  });

  it('says nothing without a scale in the project', () => {
    expect(found([page('', '.a { padding: 17px; border-radius: 8px; box-shadow: 0 0 1px red; }')])).toEqual([]);
  });

  it('keeps an exception out', () => {
    const files = [tokens, page('', '.a { padding: 17px; }')];
    const { context, literal, file } = scanUnlinkedScales(files, []).styles[0].occurrences[0];
    expect(scanUnlinkedScales(files, [{ context, literal, file }])).toEqual({ styles: [], excepted: 1 });
  });

  it('links in one write', async () => {
    const files = [tokens, page('<div class="p-[17px]"></div>', '.a { padding: 17px; }')];
    const planned = await planLink(async (path) => files.find((f) => f.path === path)!.text, scanUnlinkedScales(files, []).styles.flatMap((s) => s.occurrences));
    expect(planned.ok && planned.changes[0].after).toContain('class="p-4"');
    expect(planned.ok && planned.changes[0].after).toContain('padding: var(--spacing-4);');
  });
});
