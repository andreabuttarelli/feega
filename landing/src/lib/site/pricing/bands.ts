import type { Currency } from '../../../../../packages/pricing/src/currency';
import { formatMoneyExact } from '../../../../../packages/pricing/src/prices';

export type Band = { from: number; to: number; price: number };

export const BANDS: readonly Band[] = [
  { from: 1, to: 1, price: 0 },
  { from: 2, to: 3, price: 15 },
  { from: 4, to: 10, price: 13 },
  { from: 11, to: 25, price: 11 },
  { from: 26, to: Infinity, price: 9 }
];

export const MIN_EDITORS = 1;
export const MAX_EDITORS = 40;

const CENTS = 100;

const cents = (amount: number): number => Math.round(amount * CENTS) / CENTS;

export type BandLine = { band: Band; editors: number; subtotal: number };

export type Quote = { lines: BandLine[]; total: number; average: number };

export const bandOf = (editors: number): Band => BANDS.find((band) => editors <= band.to) ?? BANDS[BANDS.length - 1];

const editorsIn = (band: Band, editors: number): number => Math.min(editors, band.to) - band.from + 1;

export function quote(editors: number): Quote {
  const lines = BANDS.filter((band) => editors >= band.from).map((band) => {
    const count = editorsIn(band, editors);

    return { band, editors: count, subtotal: cents(count * band.price) };
  });
  const total = cents(lines.reduce((sum, line) => sum + line.subtotal, 0));

  return { lines, total, average: total / editors };
}

export function bandFill(band: Band, editors: number): number {
  const next = BANDS[BANDS.indexOf(band) + 1];
  const end = next ? next.from : MAX_EDITORS;
  const filled = (editors - band.from) / (end - band.from);

  return Math.min(1, Math.max(0, filled));
}

const range = (band: Band): string => {
  if (band.to === Infinity) {
    return `${band.from}+`;
  }

  return band.from === band.to ? `${band.from}` : `${band.from}–${band.to}`;
};

export function bandLabel(band: Band, currency: Currency): string {
  if (band.price === 0) {
    return `${range(band)} · free`;
  }

  return `${range(band)} · ${formatMoneyExact(band.price, currency)}/editor/mo`;
}

export function bandLines(line: BandLine, currency: Currency): string {
  const noun = line.editors === 1 ? 'editor' : 'editors';

  if (line.band.price === 0) {
    return `${line.editors} ${noun} free`;
  }

  return `${line.editors} ${noun} × ${formatMoneyExact(line.band.price, currency)} · ${formatMoneyExact(line.subtotal, currency)}`;
}

const PRICED = BANDS.filter((band) => band.price > 0);

const spoken = (band: Band): string => (band.to === Infinity ? `from ${band.from}` : `${band.from} to ${band.to}`);

const moneyIn = (band: Band, currencies: readonly Currency[]): string => currencies.map((currency) => formatMoneyExact(band.price, currency)).join(' or ');

export function bandsCopy(currencies: readonly Currency[]): string {
  const [first, ...rest] = PRICED;
  const opening = `the first editor is free, editors ${spoken(first)} are ${moneyIn(first, currencies)} each a month`;
  const middle = rest.slice(0, -1).map((band) => `${spoken(band)} are ${moneyIn(band, currencies)}`);
  const last = rest[rest.length - 1];

  return `${[opening, ...middle].join(', ')} and ${spoken(last)} are ${moneyIn(last, currencies)}`;
}

export const bandOffers = (currency: Currency) =>
  PRICED.map((band) => ({
    '@type': 'Offer',
    name: `Pro, editors ${spoken(band)}`,
    price: band.price,
    priceCurrency: currency,
    description: 'Per editor a month in this band. Viewers are free.'
  }));
