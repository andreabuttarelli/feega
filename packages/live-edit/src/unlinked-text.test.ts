import { describe, expect, it } from 'vitest';
import { planLink } from './unlinked-colours';
import { scanUnlinkedText } from './unlinked-text';

const THEME = { path: 'src/app.css', text: '@theme {\n  --text-lg: 1.125rem;\n  --text-lg--line-height: 1.75rem;\n}\n' };
const scan = (files: { path: string; text: string }[], exceptions = [] as { file: string; context: string; literal: string }[]) => scanUnlinkedText([THEME, ...files], exceptions);
const literals = (files: { path: string; text: string }[]) => scan(files).styles.flatMap((s) => s.occurrences.map((o) => [s.token, o.literal]));

describe('text declared by hand next to a text style', () => {
  it('finds a rule that repeats the size of a theme style', () => {
    expect(literals([{ path: 'src/a.css', text: '.a { font-size: 18px; font-weight: 600; line-height: 28px; }' }])).toEqual([['text-lg', '18px']]);
  });

  it('matches a size a pixel away', () => {
    expect(literals([{ path: 'src/a.css', text: '.a { font-size: 17.5px; font-weight: 600; }' }])).toEqual([['text-lg', '17.5px']]);
  });

  it('does not match another line height', () => {
    expect(literals([{ path: 'src/a.css', text: '.a { font-size: 18px; line-height: 1; }' }])).toEqual([]);
  });

  it('leaves a lone size and a size already on a variable', () => {
    const css = '.a { font-size: 18px; }\n.b { font-size: var(--text-lg); font-weight: 600; }';

    expect(literals([{ path: 'src/a.css', text: css }])).toEqual([]);
  });

  it('reads inline styles and Tailwind arbitrary classes', () => {
    const svelte = '<p style="font-size: 18px; font-weight: 600">a</p>\n<p class="text-[18px] font-[600]">b</p>\n';

    expect(literals([{ path: 'src/A.svelte', text: svelte }])).toEqual([['text-lg', '18px'], ['text-lg', 'text-[18px]']]);
  });

  it('matches a Tailwind preset without a theme', () => {
    const files = [{ path: 'src/A.svelte', text: '<p class="text-[14px] font-[500]">a</p>' }];

    expect(scanUnlinkedText(files, []).styles.map((s) => s.token)).toEqual(['text-sm']);
  });

  it('writes the variable in CSS and the utility in a class', async () => {
    const text = '<p style="font-size: 18px; font-weight: 600">a</p>\n<p class="hover:text-[18px] font-[600]">b</p>\n';
    const { styles } = scan([{ path: 'src/A.svelte', text }]);
    const planned = await planLink(async () => text, styles.flatMap((s) => s.occurrences));

    expect(planned.ok && planned.changes[0].after).toBe('<p style="font-size: var(--text-lg); font-weight: 600">a</p>\n<p class="hover:text-lg font-[600]">b</p>\n');
  });

  it('skips an excepted occurrence', () => {
    const file = { path: 'src/a.css', text: '.a { font-size: 18px; font-weight: 600; }' };

    expect(scan([file], [{ file: 'src/a.css', context: '.a { font-size: 18px; font-weight: 600; }', literal: '18px' }])).toMatchObject({ styles: [], excepted: 1 });
  });
});

describe('one-off text that repeats', () => {
  const one = (n: number) => `.c${n} { font-size: 23px; font-weight: 700; letter-spacing: -0.02em; }\n`;

  it('suggests a style once the same combination appears three times', () => {
    const { repeated } = scan([{ path: 'src/a.css', text: one(1) + one(2) + one(3) }]);

    expect(repeated).toMatchObject([{ count: 3, label: '23px / 700 / -0.02em' }]);
  });

  it('stays quiet for two', () => {
    expect(scan([{ path: 'src/a.css', text: one(1) + one(2) }]).repeated).toEqual([]);
  });
});
