import { describe, expect, it } from 'vitest';
import { Kind, Rewrite, type Item, type Use } from '@feega/live-edit/design-system';
import { MAX_VIEW_USES, driftOf, viewOf } from './design-view';

const use = (line: number): Use => ({ file: 'src/a.css', line, col: 1, text: 'x', rewrite: Rewrite.Css, prefix: '', part: '' });

const item = (uses: number): Item => ({ id: 'colour:#fff', kind: Kind.Colour, value: '#fff', uses: Array.from({ length: uses }, (_, i) => use(i + 1)) });

describe('viewOf', () => {
  it('keeps the full count and caps the places sent to the panel', () => {
    const [view] = viewOf([item(MAX_VIEW_USES + 5)]);

    expect(view.count).toBe(MAX_VIEW_USES + 5);
    expect(view.uses).toHaveLength(MAX_VIEW_USES);
  });

  it('sends a place as file and position only', () => {
    expect(viewOf([item(1)])[0].uses).toEqual([{ file: 'src/a.css', line: 1, col: 1, text: 'x', part: '' }]);
  });

  it('marks an item as a token or a raw value', () => {
    const token = { ...item(0), token: { name: '--c', raw: '#fff', at: { file: 'a.css', line: 1, column: 0 }, modes: {} } };

    expect(viewOf([token, item(0)]).map((v) => v.token)).toEqual(['--c', undefined]);
  });

  it('sends the value a token has in each theme', () => {
    const at = { file: 'a.css', line: 1, column: 0 };
    const token = { ...item(0), token: { name: '--c', raw: '#fff', at, modes: { Light: { raw: '#fff', at }, Dark: { raw: '#000', at } } } };

    expect(viewOf([token])[0].modes).toEqual({ Light: '#fff', Dark: '#000' });
  });
});

describe('driftOf', () => {
  const occurrence = (line: number, literal = '#fff') => ({ token: '--white', file: 'src/a.css', line, col: 4, text: literal, literal, context: `color: ${literal} ${line};`, replacement: 'var(--white)' });
  const everything = (...occurrences: ReturnType<typeof occurrence>[]) => ({ styles: [{ id: 'colour:--white', token: '--white', value: '#fff', occurrences }], excepted: 0 });
  const kept = (line: number, literal = '#fff') => ({ file: 'src/a.css', context: `color: ${literal} ${line};`, literal });

  it('sends the place, literal and replacement of each unlinked occurrence', () => {
    expect(driftOf(everything(occurrence(2)), [])).toEqual({ excepted: 0, styles: [{ token: '--white', value: '#fff', occurrences: [{ file: 'src/a.css', line: 2, col: 4, literal: '#fff', replacement: 'var(--white)' }], excepted: [] }] });
  });

  it('splits an excepted occurrence from the unlinked ones and counts it', () => {
    const view = driftOf(everything(occurrence(2), occurrence(3)), [kept(3)]);

    expect(view.excepted).toBe(1);
    expect(view.styles[0].occurrences.map((o) => o.line)).toEqual([2]);
    expect(view.styles[0].excepted.map((o) => o.line)).toEqual([3]);
  });

  it('keeps a style whose every occurrence is an exception, so it can be restored', () => {
    const view = driftOf(everything(occurrence(3)), [kept(3)]);

    expect(view.styles.map((s) => [s.token, s.occurrences.length, s.excepted.length])).toEqual([['--white', 0, 1]]);
  });
});
