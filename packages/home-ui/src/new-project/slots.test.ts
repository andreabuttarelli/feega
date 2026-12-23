import { describe, expect, it } from 'vitest';
import { Brief, CLEAN, FREE } from './fixtures';
import { compositionFor } from './compositions';
import { Composition } from './model';
import { differ } from './slots';

const [FREE_ONE, FREE_TWO] = FREE[Brief.Site];

describe('slots', () => {
  it('rejects two looks with the same composition and ground colour', () => {
    const twin = { ...FREE_TWO, composition: FREE_ONE.composition, palette: { ...FREE_TWO.palette, page: FREE_ONE.palette.page } };

    expect(differ([CLEAN[Brief.Site], FREE_ONE, FREE_TWO])).toBe(true);
    expect(differ([CLEAN[Brief.Site], FREE_ONE, twin])).toBe(false);
  });

  it('gives each slot its own composition, and rotates the free ones each round', () => {
    expect([0, 1, 2].map((slot) => compositionFor(slot, 0))).toEqual([Composition.First, Composition.Second, Composition.Third]);
    expect([1, 2].map((slot) => compositionFor(slot, 1))).toEqual([Composition.Third, Composition.Second]);
  });
});
