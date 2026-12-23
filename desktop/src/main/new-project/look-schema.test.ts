import { describe, expect, it } from 'vitest';
import { Composition, Density, LookKind, LookLayout, Scale } from '../../../../packages/home-ui/src/new-project/model';
import { ALLOWED_FONTS, lookFrom } from './look-schema';

const valid = {
  name: 'Paper',
  mood: 'warm paper, one serif',
  brand: 'Nocturne',
  palette: { page: '#f6f1e7', surface: '#fffaf0', ink: '#1b1712', muted: '#6b6256', accent: '#b4441f', onAccent: '#ffffff', line: '#ded5c4', spot: '#b4441f' },
  display: 'Fraunces',
  body: 'DM Sans',
  displayWeight: 600,
  displayTracking: '-0.03em',
  displayCase: 'none',
  radius: 12,
  headline: 'Trains that sleep with you.',
  lede: 'Fourteen night routes across Europe.',
  button: 'Book a seat',
  section: 'Tonight',
  nav: ['Trains', 'Fares', 'Help'],
  items: [
    { title: 'Paris to Vienna', line: 'Departs 21:40' },
    { title: 'Berlin to Rome', line: 'Departs 19:55' },
    { title: 'Amsterdam to Zurich', line: 'Departs 22:10' }
  ],
  layout: 'poster',
  density: 'regular',
  scale: 'large'
};

const FREE_SLOT = 1;
const CLEAN_SLOT = 0;
const ROUND = 0;

const read = (change: object, slot = FREE_SLOT) => lookFrom(JSON.stringify({ ...valid, ...change }), slot, ROUND);

describe('lookFrom', () => {
  it('accepts a complete look and tags it by slot', () => {
    const result = read({});

    expect(result.ok).toBe(true);
    expect(result.ok && result.look.kind).toBe(LookKind.Free);
    expect(result.ok && result.look.layout).toBe(LookLayout.Poster);
  });

  it('reads json inside a fenced reply', () => {
    const result = lookFrom(`Here it is\n\`\`\`json\n${JSON.stringify(valid)}\n\`\`\``, FREE_SLOT, ROUND);

    expect(result.ok).toBe(true);
  });

  it('refuses a font that is not on the list', () => {
    expect(read({ display: 'Comic Sans MS' }).ok).toBe(false);
    expect(ALLOWED_FONTS).toContain('Fraunces');
  });

  it('refuses a colour that could carry css', () => {
    expect(read({ palette: { ...valid.palette, accent: 'red; background:url(//x)' } }).ok).toBe(false);
    expect(read({ palette: { ...valid.palette, accent: 'red' } }).ok).toBe(false);
  });

  it('refuses markup in copy', () => {
    expect(read({ headline: '<img src=x onerror=alert(1)>' }).ok).toBe(false);
  });

  it('refuses a radius or weight out of range', () => {
    expect(read({ radius: 80 }).ok).toBe(false);
    expect(read({ displayWeight: 1200 }).ok).toBe(false);
  });

  it('refuses a tracking that is not a short em value', () => {
    expect(read({ displayTracking: 'calc(1px)' }).ok).toBe(false);
  });

  it('refuses text the reader cannot read on the page', () => {
    expect(read({ palette: { ...valid.palette, ink: '#f7f2e8' } }).ok).toBe(false);
  });

  it('forces the clean layout on slot zero and refuses it elsewhere', () => {
    const clean = read({ layout: 'poster' }, CLEAN_SLOT);

    expect(clean.ok && clean.look.layout).toBe(LookLayout.Clean);
    expect(clean.ok && clean.look.kind).toBe(LookKind.Clean);
    expect(read({ layout: 'clean' }, FREE_SLOT).ok).toBe(false);
  });

  it('refuses text that is not json', () => {
    expect(lookFrom('Sorry, I cannot', FREE_SLOT, ROUND).ok).toBe(false);
  });

  it('refuses a missing field', () => {
    const { items: _items, ...rest } = valid;

    expect(lookFrom(JSON.stringify(rest), FREE_SLOT, ROUND).ok).toBe(false);
  });

  it('applies the composition of the slot, whatever the reply says', () => {
    const composed = (slot: number) => {
      const result = read({ composition: 'first' }, slot);

      return result.ok && result.look.composition;
    };

    expect([0, 1, 2].map(composed)).toEqual([Composition.First, Composition.Second, Composition.Third]);
  });

  it('reads density and scale, and refuses others', () => {
    const result = read({});

    expect(result.ok && [result.look.density, result.look.scale]).toEqual([Density.Regular, Scale.Large]);
    expect(read({ density: 'huge' }).ok).toBe(false);
  });

  it('reads the table that fits the request, and refuses a ragged one', () => {
    const table = { head: ['Order', 'Customer', 'Total'], rows: [['#1042', 'Lena', '38 euro'], ['#1041', 'Marco', '112 euro'], ['#1040', 'Ines', '24 euro']] };
    const result = read({ table });

    expect(result.ok && result.look.dash?.rows[0]).toEqual(['#1042', 'Lena', '38 euro']);
    expect(read({ table: { ...table, rows: [['#1042', 'Lena']] } }).ok).toBe(false);
  });

  it('cuts a lede that runs long at a word instead of dropping the look', () => {
    const lede = 'Small classes in a quiet studio, seven days a week. See the times, pick a mat and book in under a minute, then arrive early and unroll it.';
    const result = read({ lede });

    expect(result.ok && result.look.lede.length).toBeLessThanOrEqual(120);
    expect(result.ok && lede.startsWith(result.look.lede)).toBe(true);
    expect(result.ok && result.look.lede.endsWith(' ')).toBe(false);
  });
});
