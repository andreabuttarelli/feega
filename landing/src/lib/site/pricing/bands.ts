import type { Currency } from '../../../../../packages/pricing/src/currency';
import { formatMoneyExact } from '../../../../../packages/pricing/src/prices';

export type Band = { from: number; to: number; price: number };

export const BANDS: readonly Band[] = [
  { from: 1, to: 3, price: 15 },
  { from: 4, to: 10, price: 13 },
  { from: 11, to: 25, price: 11 },
  { from: 26, to: Infinity, price: 9 }
];

const spoken = (band: Band): string => (band.to === Infinity ? `from ${band.from}` : `${band.from} to ${band.to}`);

const moneyIn = (band: Band, currencies: readonly Currency[]): string => currencies.map((currency) => formatMoneyExact(band.price, currency)).join(' or ');

export function bandsCopy(currencies: readonly Currency[]): string {
  const [first, ...rest] = BANDS;
  const opening = `editors ${spoken(first)} are ${moneyIn(first, currencies)} each a month`;
  const middle = rest.slice(0, -1).map((band) => `${spoken(band)} are ${moneyIn(band, currencies)}`);
  const last = rest[rest.length - 1];

  return `${[opening, ...middle].join(', ')} and ${spoken(last)} are ${moneyIn(last, currencies)}`;
}

export const bandOffers = (currency: Currency) =>
  BANDS.map((band) => ({
    '@type': 'Offer',
    name: `Feega Teams, editors ${spoken(band)}`,
    price: band.price,
    priceCurrency: currency,
    description: 'Per editor a month in this band. Viewers are free.'
  }));
