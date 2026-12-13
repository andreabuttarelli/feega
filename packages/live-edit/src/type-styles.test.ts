import { describe, expect, it } from 'vitest';
import { Origin, scanTypography } from './type-styles';

const rowOf = (rows: ReturnType<typeof scanTypography>, name: string) => rows.find((r) => r.name === name);

describe('type styles of a project', () => {
  it('reads a rule that sets family, size, weight, line-height and tracking', () => {
    const css = "h1 {\n  font-family: 'Inter', sans-serif;\n  font-size: 48px;\n  font-weight: 600;\n  line-height: 1.05;\n  letter-spacing: -0.05em;\n}\n";

    expect(rowOf(scanTypography([{ path: 'src/app.css', text: css }]), 'h1')).toMatchObject({ origin: Origin.Rule, family: "'Inter', sans-serif", size: '48px', weight: '600', leading: '1.05', tracking: '-0.05em', file: 'src/app.css', line: 1 });
  });

  it('reads style blocks of components and class rules', () => {
    const svelte = '<p class="caption">x</p>\n<style>\n  .caption { font-size: .75rem; }\n</style>\n';

    expect(rowOf(scanTypography([{ path: 'src/A.svelte', text: svelte }]), '.caption')).toMatchObject({ size: '.75rem', line: 3 });
  });

  it('skips rules that set no type property, pseudo selectors and variable-only blocks', () => {
    const css = ':root { --x: 1px; }\n.a { color: red; }\n.b:hover { font-size: 20px; }\n';

    expect(scanTypography([{ path: 'src/app.css', text: css }])).toEqual([]);
  });

  it('resolves var() through the declared tokens', () => {
    const css = ':root { --text-base: 1rem; --font-body: Inter; }\nbody { font-size: var(--text-base); font-family: var(--font-body); }\n';

    expect(rowOf(scanTypography([{ path: 'src/app.css', text: css }]), 'body')).toMatchObject({ size: '1rem', family: 'Inter' });
  });

  it('reads Tailwind theme sizes with their line-height, and font families', () => {
    const css = "@theme {\n  --text-lg: 1.125rem;\n  --text-lg--line-height: 1.75rem;\n  --font-display: 'Fraunces', serif;\n}\n";
    const rows = scanTypography([{ path: 'src/app.css', text: css }]);

    expect([rowOf(rows, 'text-lg'), rowOf(rows, 'font-display')]).toMatchObject([{ origin: Origin.Token, size: '1.125rem', leading: '1.75rem' }, { origin: Origin.Token, family: "'Fraunces', serif" }]);
  });

  it('turns a Tailwind class combination into a style with the real values', () => {
    const svelte = '<h2 class="text-lg font-semibold leading-tight">x</h2>\n';

    expect(rowOf(scanTypography([{ path: 'src/A.svelte', text: svelte }]), 'text-lg font-semibold leading-tight')).toMatchObject({ origin: Origin.Class, size: '1.125rem', weight: '600', leading: '1.25', line: 1 });
  });

  it('lets a theme size override the Tailwind default', () => {
    const files = [{ path: 'src/app.css', text: '@theme { --text-lg: 20px; }\n' }, { path: 'src/A.svelte', text: '<p class="text-lg">x</p>\n' }];

    expect(rowOf(scanTypography(files), 'text-lg')).toMatchObject({ origin: Origin.Token, size: '20px' });
  });

  it('orders the biggest size first', () => {
    const css = '.small { font-size: 12px; }\n.big { font-size: 3rem; }\n';

    expect(scanTypography([{ path: 'src/app.css', text: css }]).map((r) => r.name)).toEqual(['.big', '.small']);
  });
});

describe('rows of one stylesheet', () => {
  it('give each rule its own id when a selector repeats', () => {
    const css = 'h1 { font-size: 80px; }\nh1 { font-size: 40px; }\n';
    const ids = scanTypography([{ path: 'src/app.css', text: css }]).map((r) => r.id);

    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});

describe('theme variables that are not type styles', () => {
  it('leaves colours named text-* and font weights out', () => {
    const css = '@theme {\n  --text-primary: #111;\n  --font-weight-bold: 700;\n}\n';

    expect(scanTypography([{ path: 'src/app.css', text: css }])).toEqual([]);
  });
});
