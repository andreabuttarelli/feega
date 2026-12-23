import { describe, expect, it } from 'vitest';
import { Kind } from './import-kinds';
import { tokensOfPenpot } from './penpot-tokens';

const token = ($type: string, $value: unknown) => ({ $type, $value, $description: '' });

const themed = (themes: object[], metadata: object, sets: object) => ({ data: { tokensLib: { $themes: themes, $metadata: metadata, ...sets } } });

const plain = (set: object) => themed([], { tokenSetOrder: ['core'], activeThemes: [], activeSets: [] }, { core: set });

const valuesOf = (file: unknown) => Object.fromEntries(tokensOfPenpot(file).tokens.map((t) => [t.mode ? `${t.name}@${t.mode}` : t.name, t.value]));

describe('tokensOfPenpot', () => {
  it('reads each token type into the project name for its kind', () => {
    const file = plain({
      colors: { red: { 600: token('color', '#E53E3E') } },
      spacing: { 4: token('spacing', '16') },
      radius: { md: token('borderRadius', '8px') },
      heading: { font: token('fontFamilies', ['Work Sans', 'serif']), size: token('fontSizes', '2rem') },
      layout: { gap: token('dimension', '24') }
    });

    expect(tokensOfPenpot(file)).toEqual({
      tokens: [
        { name: '--color-red-600', kind: Kind.Color, value: '#e53e3e' },
        { name: '--spacing-4', kind: Kind.Spacing, value: '16px' },
        { name: '--radius-md', kind: Kind.Radius, value: '8px' },
        { name: '--font-heading-font', kind: Kind.Font, value: 'Work Sans, serif' },
        { name: '--text-heading-size', kind: Kind.Size, value: '2rem' },
        { name: '--spacing-layout-gap', kind: Kind.Spacing, value: '24px' }
      ],
      leftOut: 0
    });
  });

  it('follows references, through other references and inside math', () => {
    const file = plain({
      base: token('spacing', '4 + 4'),
      double: token('spacing', '{base} * 2'),
      brand: token('color', '#ff0000'),
      accent: token('color', '{brand}'),
      veil: token('color', 'rgba({accent}, 0.5)')
    });

    expect(valuesOf(file)).toEqual({
      '--spacing-base': '8px',
      '--spacing-double': '16px',
      '--color-brand': '#ff0000',
      '--color-accent': '#ff0000',
      '--color-veil': 'rgba(255, 0, 0, 0.5)'
    });
  });

  it('counts what it cannot import instead of guessing a value', () => {
    const file = plain({
      loop: token('color', '{pool}'),
      pool: token('color', '{loop}'),
      lost: token('spacing', '{nowhere} * 2'),
      pair: token('spacing', '4px 8px'),
      faded: token('opacity', '0.5'),
      ok: token('spacing', '4')
    });

    expect(tokensOfPenpot(file)).toEqual({ tokens: [{ name: '--spacing-ok', kind: Kind.Spacing, value: '4px' }], leftOut: 5 });
  });

  it('never lets a value close the declaration it is written into', () => {
    const file = plain({ a: token('color', 'red; } body { display: none'), b: token('fontFamilies', 'Inter; } * { color: red') });

    expect(tokensOfPenpot(file)).toEqual({ tokens: [], leftOut: 2 });
  });

  it.each(['Inter"; } * { color: red', "Inter'", 'In[ter]', 'In{ter}', 'Inter;', 'In\\ter', 'In`ter`', 'Inter\nBold', '<b>Inter</b>', 'Inter */', 'url(x)', 'Inter, "Evil"'])('leaves out the font name %j', (family) => {
    const file = plain({ a: token('fontFamilies', family), b: token('fontFamilies', ['Inter', family]), c: token('typography', { fontFamilies: [family], fontSizes: '12' }) });

    expect(tokensOfPenpot(file).tokens.filter((each) => each.kind === Kind.Font)).toEqual([]);
  });

  it.each(['Inter', 'Noto Sans JP', 'IBM Plex Sans', 'Source Serif 4', 'DM Mono'])('keeps the font name %j', (family) => {
    expect(valuesOf(plain({ a: token('fontFamilies', [family, 'sans-serif']) }))).toEqual({ '--font-a': `${family}, sans-serif` });
  });

  it('splits a typography token into its font and its size', () => {
    const file = plain({ h1: token('typography', { fontFamilies: ['Aboreto'], fontSizes: '12', fontWeights: '300' }), title: token('typography', '{h1}') });

    expect(valuesOf(file)).toEqual({ '--font-h1': 'Aboreto', '--text-h1': '12px', '--font-title': 'Aboreto', '--text-title': '12px' });
  });

  it('writes shadows as CSS, layer by layer', () => {
    const file = plain({
      ink: token('color', '#000000'),
      card: token('shadow', [
        { offsetX: '0', offsetY: '4', blur: '12', spread: '0', color: 'rgba({ink}, 0.25)', inset: false },
        { offsetX: '0', offsetY: '1px', blur: '0', spread: '0', color: '{ink}', inset: true }
      ])
    });

    expect(valuesOf(file)['--shadow-card']).toBe('0px 4px 12px 0px rgba(0, 0, 0, 0.25), inset 0px 1px 0px 0px #000000');
  });

  it('lets a later set override an earlier one', () => {
    const file = themed([], { tokenSetOrder: ['core', 'brand/new'] }, { 'brand/new': { main: token('color', '#222222') }, core: { main: token('color', '#111111') } });

    expect(valuesOf(file)).toEqual({ '--color-main': '#222222' });
  });

  describe('themes', () => {
    const sets = {
      core: { white: token('color', '#ffffff'), black: token('color', '#000000'), same: token('color', '#ff0000') },
      light: { surface: token('color', '{white}') },
      dark: { surface: token('color', '{black}') }
    };
    const theme = (name: string, set: string) => ({ id: name, name, group: 'Mode', selectedTokenSets: { core: 'source', [set]: 'enabled', light: set === 'light' ? 'enabled' : 'disabled' } });
    const order = { tokenSetOrder: ['core', 'light', 'dark'] };

    it('writes the other themes of a group as modes, only where they differ', () => {
      const file = themed([theme('Light', 'light'), theme('Dark', 'dark')], { ...order, activeThemes: ['Mode/Light'] }, sets);

      expect(valuesOf(file)).toEqual({ '--color-white': '#ffffff', '--color-black': '#000000', '--color-same': '#ff0000', '--color-surface': '#ffffff', '--color-surface@Dark': '#000000' });
    });

    it('keeps Light as the base even when the file was left on Dark', () => {
      const file = themed([theme('Dark', 'dark'), theme('Light', 'light')], { ...order, activeThemes: ['Mode/Dark'] }, sets);

      expect(valuesOf(file)).toMatchObject({ '--color-surface': '#ffffff', '--color-surface@Dark': '#000000' });
    });

    it('counts a token that only another theme breaks', () => {
      const file = themed([theme('Light', 'light'), theme('Dark', 'dark')], order, { ...sets, dark: { surface: token('color', '{nowhere}') } });

      expect(tokensOfPenpot(file).leftOut).toBe(1);
    });

    it('starts from the active theme when none is called Light', () => {
      const file = themed([theme('Acme', 'light'), theme('Globex', 'dark')], { ...order, activeThemes: ['Mode/Globex'] }, sets);

      expect(valuesOf(file)).toMatchObject({ '--color-surface': '#000000', '--color-surface@Acme': '#ffffff' });
    });
  });

  it('reads library colours and typographies, and lets a token win over them', () => {
    const file = {
      data: {
        colors: {
          a: { id: 'a', name: 'Main', path: 'Brand / Core', color: '#ABCDEF', opacity: 1 },
          b: { id: 'b', name: 'veil', path: '', color: '#000000', opacity: 0.4 },
          c: { id: 'c', name: 'sky', gradient: { type: 'linear', stops: [] } }
        },
        typographies: { t: { id: 't', name: 'H1', path: 'Heading', fontFamily: 'Work Sans', fontSize: '48' } },
        tokensLib: { core: { veil: token('color', '#ffffff') } }
      }
    };

    expect(tokensOfPenpot(file).leftOut).toBe(1);
    expect(valuesOf(file)).toEqual({ '--color-brand-core-main': '#abcdef', '--color-veil': '#ffffff', '--font-heading-h1': 'Work Sans', '--text-heading-h1': '48px' });
  });

  for (const file of [null, 'x', {}, { data: null }, { data: { tokensLib: null } }, { data: { tokensLib: { $themes: 'x', $metadata: 3, core: 'x' } } }]) {
    it(`finds nothing in ${JSON.stringify(file)}`, () => {
      expect(tokensOfPenpot(file)).toEqual({ tokens: [], leftOut: 0 });
    });
  }
});
