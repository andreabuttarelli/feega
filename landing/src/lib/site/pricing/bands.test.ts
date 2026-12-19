import { describe, expect, it } from 'vitest';
import { BANDS, bandLabel, bandLines, bandOf, bandFill, bandOffers, bandsCopy, quote } from './bands';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { CloudInterval } from '../../../../../packages/pricing/src/prices';

const monthly = (editors: number) => quote(editors, CloudInterval.Monthly);

describe('the editor bands', () => {
  it('charges 12 editors 143', () => {
    expect(monthly(12).total).toBe(143);
  });

  it('keeps one editor free', () => {
    expect(monthly(1).total).toBe(0);
  });

  it('charges 3 editors 30', () => {
    expect(monthly(3).total).toBe(30);
  });

  it('prices every editor at the band it falls in', () => {
    expect(monthly(10).total).toBe(30 + 7 * 13);
    expect(monthly(25).total).toBe(30 + 7 * 13 + 15 * 11);
    expect(monthly(30).total).toBe(30 + 7 * 13 + 15 * 11 + 5 * 9);
  });

  it('takes 20 percent off billed annually', () => {
    expect(quote(12, CloudInterval.Annual).total).toBeCloseTo(114.4);
    expect(quote(1, CloudInterval.Annual).total).toBe(0);
  });

  it('averages the bill over the editors', () => {
    expect(monthly(12).average).toBeCloseTo(143 / 12);
  });

  it('splits the editors into the bands they reach', () => {
    expect(monthly(12).lines).toEqual([
      { band: BANDS[0], editors: 1, subtotal: 0 },
      { band: BANDS[1], editors: 2, subtotal: 30 },
      { band: BANDS[2], editors: 7, subtotal: 91 },
      { band: BANDS[3], editors: 2, subtotal: 22 }
    ]);
  });

  it('finds the band of an editor count', () => {
    expect([1, 2, 3, 4, 10, 11, 25, 26, 99].map((n) => BANDS.indexOf(bandOf(n)))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('labels each band with its price in the currency of the switch', () => {
    expect(bandLabel(BANDS[0], Currency.Eur, CloudInterval.Monthly)).toBe('1 · free');
    expect(bandLabel(BANDS[1], Currency.Eur, CloudInterval.Monthly)).toBe('2–3 · €15/editor/mo');
    expect(bandLabel(BANDS[4], Currency.Usd, CloudInterval.Monthly)).toBe('26+ · $9/editor/mo');
    expect(bandLabel(BANDS[2], Currency.Usd, CloudInterval.Annual)).toBe('4–10 · $10.40/editor/mo');
  });

  it('writes the box of a band', () => {
    const [free, pair, mid] = monthly(12).lines;

    expect(bandLines(free, Currency.Eur, CloudInterval.Monthly)).toBe('1 editor free');
    expect(bandLines(pair, Currency.Eur, CloudInterval.Monthly)).toBe('2 editors × €15 · €30');
    expect(bandLines(mid, Currency.Usd, CloudInterval.Monthly)).toBe('7 editors × $13 · $91');
  });

  it('fills a band segment up to the knob', () => {
    expect([1, 2, 3, 4, 7, 10, 11].map((n) => bandFill(BANDS[2], n))).toEqual([0, 0, 0, 0, 3 / 7, 6 / 7, 1]);
    expect(bandFill(BANDS[0], 1)).toBe(0);
    expect(bandFill(BANDS[0], 2)).toBe(1);
  });
});

describe('the bands in words', () => {
  it('says every band in the currencies given', () => {
    expect(bandsCopy([Currency.Eur])).toBe(
      'the first editor is free, editors 2 to 3 are €15 each a month, 4 to 10 are €13, 11 to 25 are €11 and from 26 are €9, with 20% off billed annually'
    );
    expect(bandsCopy([Currency.Eur, Currency.Usd])).toContain('editors 2 to 3 are €15 or $15 each a month');
  });

  it('lists an offer for every priced band', () => {
    expect(bandOffers(Currency.Usd).map((offer) => [offer.name, offer.price, offer.priceCurrency])).toEqual([
      ['Pro, editors 2 to 3', 15, 'USD'],
      ['Pro, editors 4 to 10', 13, 'USD'],
      ['Pro, editors 11 to 25', 11, 'USD'],
      ['Pro, editors from 26', 9, 'USD']
    ]);
  });
});
