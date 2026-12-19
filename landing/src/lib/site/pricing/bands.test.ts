import { describe, expect, it } from 'vitest';
import { BANDS, bandLabel, bandLines, bandOf, bandFill, bandOffers, editorsAt, knobAt, bandsCopy, quote } from './bands';
import { Currency } from '../../../../../packages/pricing/src/currency';

const monthly = (editors: number) => quote(editors);

describe('the editor bands', () => {
  it('charges 12 editors 158', () => {
    expect(monthly(12).total).toBe(158);
  });

  it('charges one editor 15', () => {
    expect(monthly(1).total).toBe(15);
  });

  it('charges 2 and 3 editors 30 and 45', () => {
    expect(monthly(2).total).toBe(30);
    expect(monthly(3).total).toBe(45);
  });

  it('prices every editor at the band it falls in', () => {
    expect(monthly(10).total).toBe(45 + 7 * 13);
    expect(monthly(25).total).toBe(45 + 7 * 13 + 15 * 11);
    expect(monthly(30).total).toBe(45 + 7 * 13 + 15 * 11 + 5 * 9);
  });

  it('averages the bill over the editors', () => {
    expect(monthly(12).average).toBeCloseTo(158 / 12);
  });

  it('splits the editors into the bands they reach', () => {
    expect(monthly(12).lines).toEqual([
      { band: BANDS[0], editors: 3, subtotal: 45 },
      { band: BANDS[1], editors: 7, subtotal: 91 },
      { band: BANDS[2], editors: 2, subtotal: 22 }
    ]);
  });

  it('finds the band of an editor count', () => {
    expect([1, 2, 3, 4, 10, 11, 25, 26, 99].map((n) => BANDS.indexOf(bandOf(n)))).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it('labels each band with its price in the currency of the switch', () => {
    expect(BANDS).toHaveLength(4);
    expect(bandLabel(BANDS[0], Currency.Eur)).toBe('1–3 · €15/editor/mo');
    expect(bandLabel(BANDS[3], Currency.Usd)).toBe('26+ · $9/editor/mo');
  });

  it('writes the box of a band', () => {
    const [first, mid] = monthly(12).lines;

    expect(bandLines(first, Currency.Eur)).toBe('3 editors × €15 · €45');
    expect(bandLines(mid, Currency.Usd)).toBe('7 editors × $13 · $91');
  });

  it('puts the knob in the column of its band, never on an edge', () => {
    expect(knobAt(1)).toEqual({ column: 0, within: 0.5 / 3 });
    expect(knobAt(2)).toEqual({ column: 0, within: 0.5 });
    expect(knobAt(3)).toEqual({ column: 0, within: 2.5 / 3 });
    expect(knobAt(4).within).toBeCloseTo(0.5 / 7);
    expect(knobAt(7)).toEqual({ column: 1, within: 3.5 / 7 });
    expect(knobAt(26).within).toBeCloseTo(0.5 / 15);
    expect(knobAt(40).within).toBeCloseTo(14.5 / 15);
  });

  it('keeps every knob place strictly inside its column', () => {
    for (let editors = 1; editors <= 40; editors++) {
      const { within } = knobAt(editors);

      expect(within).toBeGreaterThan(0);
      expect(within).toBeLessThan(1);
    }
  });

  it('snaps a place in a column to the nearest editor', () => {
    expect(editorsAt(0, 0)).toBe(1);
    expect(editorsAt(0, 0.5)).toBe(2);
    expect(editorsAt(0, 1)).toBe(3);
    expect(editorsAt(1, 0)).toBe(4);
    expect(editorsAt(1, 0.5)).toBe(7);
    expect(editorsAt(3, 0)).toBe(26);
    expect(editorsAt(3, 1)).toBe(40);
  });

  it('gets every editor count back from its own knob place', () => {
    for (let editors = 1; editors <= 40; editors++) {
      const { column, within } = knobAt(editors);

      expect(editorsAt(column, within)).toBe(editors);
    }
  });

  it('fills the columns before the knob, and the knob column up to it', () => {
    expect(BANDS.map((band) => bandFill(band, 7))).toEqual([1, 3.5 / 7, 0, 0]);
    expect(BANDS.map((band) => bandFill(band, 1))).toEqual([0.5 / 3, 0, 0, 0]);
    expect(BANDS.map((band) => bandFill(band, 40))).toEqual([1, 1, 1, 14.5 / 15]);
  });
});

describe('the bands in words', () => {
  it('says every band in the currencies given', () => {
    expect(bandsCopy([Currency.Eur])).toBe(
      'editors 1 to 3 are €15 each a month, 4 to 10 are €13, 11 to 25 are €11 and from 26 are €9'
    );
    expect(bandsCopy([Currency.Eur, Currency.Usd])).toContain('editors 1 to 3 are €15 or $15 each a month');
  });

  it('lists an offer for every priced band', () => {
    expect(bandOffers(Currency.Usd).map((offer) => [offer.name, offer.price, offer.priceCurrency])).toEqual([
      ['Pro, editors 1 to 3', 15, 'USD'],
      ['Pro, editors 4 to 10', 13, 'USD'],
      ['Pro, editors 11 to 25', 11, 'USD'],
      ['Pro, editors from 26', 9, 'USD']
    ]);
  });
});
