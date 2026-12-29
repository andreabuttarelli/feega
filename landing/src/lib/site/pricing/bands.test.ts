import { describe, expect, it } from 'vitest';
import { bandOffers, bandsCopy } from './bands';
import { Currency } from '../../../../../packages/pricing/src/currency';

describe('the bands in words', () => {
  it('says every band in the currencies given', () => {
    expect(bandsCopy([Currency.Eur])).toBe(
      'editors 1 to 3 are €15 each a month, 4 to 10 are €13, 11 to 25 are €11 and from 26 are €9'
    );
    expect(bandsCopy([Currency.Eur, Currency.Usd])).toContain('editors 1 to 3 are €15 or $15 each a month');
  });

  it('lists an offer for every priced band', () => {
    expect(bandOffers(Currency.Usd).map((offer) => [offer.name, offer.price, offer.priceCurrency])).toEqual([
      ['Feega Teams, editors 1 to 3', 15, 'USD'],
      ['Feega Teams, editors 4 to 10', 13, 'USD'],
      ['Feega Teams, editors 11 to 25', 11, 'USD'],
      ['Feega Teams, editors from 26', 9, 'USD']
    ]);
  });
});
