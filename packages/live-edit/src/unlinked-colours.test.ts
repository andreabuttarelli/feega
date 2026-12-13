import { describe, expect, it } from 'vitest';
import { occurrencesAt, planLink, scanUnlinked, type Exception, type UnlinkedStyle } from './unlinked-colours';

const THEME = { path: 'src/app.css', text: ':root {\n  --white: #fff;\n  --ink: #111111;\n  --glass: rgba(255, 255, 255, 0.5);\n}\n' };
const TAILWIND_THEME = { path: 'src/app.css', text: '@theme {\n  --color-white: #ffffff;\n}\n' };

const drift = (files: { path: string; text: string }[], exceptions: Exception[] = [], base = THEME) => scanUnlinked([base, ...files], exceptions);
const scan = (files: { path: string; text: string }[]) => drift(files).styles;
const white = (styles: UnlinkedStyle[]) => styles.find((s) => s.token === '--white');
const literals = (styles: UnlinkedStyle[], token = '--white') => styles.find((s) => s.token === token)?.occurrences.map((o) => o.literal) ?? [];

describe('detecting colours that skip their style', () => {
  it('finds hex, short hex, rgb, hsl, oklch and named literals equal to a style', () => {
    const css = '.a { color: #ffffff; background: #FFF; border-color: rgb(255 255 255); outline-color: hsl(0 0% 100%); fill: oklch(1 0 0); stroke: white; }';

    expect(literals(scan([{ path: 'src/a.css', text: css }]))).toEqual(['#ffffff', '#FFF', 'rgb(255 255 255)', 'hsl(0 0% 100%)', 'oklch(1 0 0)', 'white']);
  });

  it('reports file, line and column of each occurrence', () => {
    const [found] = white(scan([{ path: 'src/a.css', text: '.a {\n  color: #fff;\n}\n' }]))!.occurrences;

    expect([found.file, found.line, found.col]).toEqual(['src/a.css', 2, 10]);
  });

  it('matches a near-equal colour but not a visibly different one', () => {
    const css = '.a { color: #fefefe; } .b { color: #f0f0f0; }';

    expect(literals(scan([{ path: 'src/a.css', text: css }]))).toEqual(['#fefefe']);
  });

  it('does not take translucent white for white', () => {
    const css = '.a { color: rgba(255,255,255,.5); }';

    expect(white(scan([{ path: 'src/a.css', text: css }]))).toBeUndefined();
  });

  it('links translucent white to a style with the same alpha', () => {
    const css = '.a { color: rgba(255,255,255,.5); }';
    const styles = scan([{ path: 'src/a.css', text: css }]);

    expect(literals(styles, '--glass')).toEqual(['rgba(255,255,255,.5)']);
  });

  it('matches each stop of a gradient', () => {
    const css = '.a { background: linear-gradient(90deg, #fff 0%, #111 100%); }';
    const styles = scan([{ path: 'src/a.css', text: css }]);

    expect([literals(styles), literals(styles, '--ink')]).toEqual([['#fff'], ['#111']]);
  });

  it('reads style blocks and inline styles of components', () => {
    const svelte = '<div style="color: #fff">x</div>\n<style>\n  p { color: #ffffff; }\n</style>\n';

    expect(literals(scan([{ path: 'src/A.svelte', text: svelte }]))).toEqual(['#fff', '#ffffff']);
  });

  it('reads colours in a JSX style object', () => {
    const tsx = "export const A = () => <div style={{ color: '#fff', padding: 4 }} />;\n";

    expect(literals(scan([{ path: 'src/A.tsx', text: tsx }]))).toEqual(['#fff']);
  });

  it('reads Tailwind arbitrary values with their variants', () => {
    const html = '<div class="bg-[#fff] hover:text-[#ffffff] w-[10px] bg-[#fff]/50"></div>\n';

    expect(literals(scan([{ path: 'src/A.svelte', text: html }]))).toEqual(['#fff', '#ffffff']);
  });

  it('reads inline SVG attributes but not SVG files', () => {
    const inline = '<svg><path fill="#fff" /></svg>\n';
    const files = [{ path: 'src/A.svelte', text: inline }, { path: 'static/logo.svg', text: inline }];

    expect(white(scan(files))!.occurrences.map((o) => o.file)).toEqual(['src/A.svelte']);
  });

  it('leaves the declarations of the styles themselves alone', () => {
    expect(white(scan([]))).toBeUndefined();
  });

  it('counts a theme colour as a style', () => {
    const styles = drift([{ path: 'src/a.css', text: '.a { color: #fff; }' }], [], TAILWIND_THEME).styles;

    expect(literals(styles, '--color-white')).toEqual(['#fff']);
  });

  it('lists only styles that have occurrences', () => {
    expect(scan([{ path: 'src/a.css', text: '.a { color: #123456; }' }])).toEqual([]);
  });
});

describe('exceptions', () => {
  const file = { path: 'src/a.css', text: '.a {\n  color: #fff;\n}\n.b {\n  color: #fff;\n}\n' };

  it('hides an excepted occurrence from the styles and counts it', () => {
    const { styles, excepted } = drift([file], [{ file: 'src/a.css', context: 'color: #fff;', literal: '#fff' }]);

    expect([styles, excepted]).toEqual([[], 2]);
  });

  it('keeps an occurrence whose line is not excepted', () => {
    const { styles, excepted } = drift([{ path: 'src/a.css', text: '.a { color: #fff; }\n.b { color: #fefefe; }' }], [{ file: 'src/a.css', context: '.a { color: #fff; }', literal: '#fff' }]);

    expect([styles[0].occurrences.map((o) => o.literal), excepted]).toEqual([['#fefefe'], 1]);
  });
});

describe('rewriting per syntax', () => {
  const run = async (path: string, text: string, files = [THEME]) => {
    const { styles } = scanUnlinked([...files, { path, text }], []);
    const planned = await planLink(async (p) => (p === path ? text : null), styles.flatMap((s) => s.occurrences));

    return planned.ok ? planned.changes.find((c) => c.path === path)!.after : planned.reason;
  };

  it('writes var() in a stylesheet', async () => {
    expect(await run('src/a.css', '.a { color: #fff; border: 1px solid #FFFFFF; }')).toBe('.a { color: var(--white); border: 1px solid var(--white); }');
  });

  it('writes var() in a style block, an inline style and a gradient stop', async () => {
    const out = await run('src/A.svelte', '<p style="color: #fff"></p>\n<style>\n  p { background: linear-gradient(#fff, #111); }\n</style>\n');

    expect(out).toBe('<p style="color: var(--white)"></p>\n<style>\n  p { background: linear-gradient(var(--white), var(--ink)); }\n</style>\n');
  });

  it('keeps the quote style in a JSX object', async () => {
    expect(await run('src/A.tsx', "<div style={{ color: '#fff', background: \"#111\" }} />")).toBe("<div style={{ color: 'var(--white)', background: \"var(--ink)\" }} />");
  });

  it('writes the utility of a Tailwind theme colour', async () => {
    const out = await run('src/A.svelte', '<div class="hover:bg-[#fff] text-[#ffffff]"></div>', [TAILWIND_THEME]);

    expect(out).toBe('<div class="hover:bg-white text-white"></div>');
  });

  it('writes an arbitrary var() for a plain CSS variable', async () => {
    expect(await run('src/A.svelte', '<div class="bg-[#fff]"></div>')).toBe('<div class="bg-[var(--white)]"></div>');
  });

  it('writes var() in an SVG attribute', async () => {
    expect(await run('src/A.svelte', '<path fill="#fff" />')).toBe('<path fill="var(--white)" />');
  });

  it('refuses when the file changed since the scan', async () => {
    const { styles } = scanUnlinked([THEME, { path: 'src/a.css', text: '.a { color: #fff; }' }], []);
    const planned = await planLink(async () => '.a { color: #000; }', styles.flatMap((s) => s.occurrences));

    expect(planned.ok).toBe(false);
  });
});

describe('picking occurrences to link', () => {
  const { styles } = drift([{ path: 'src/a.css', text: '.a { color: #fff; }\n.b { color: #ffffff; }\n' }]);

  it('takes every occurrence of a style when no place is given', () => {
    expect(occurrencesAt(styles, '--white').map((o) => o.line)).toEqual([1, 2]);
  });

  it('takes the one at a place', () => {
    expect(occurrencesAt(styles, '--white', { file: 'src/a.css', line: 2, col: 13 }).map((o) => o.literal)).toEqual(['#ffffff']);
  });

  it('takes nothing for an unknown style', () => {
    expect(occurrencesAt(styles, '--nope')).toEqual([]);
  });
});
