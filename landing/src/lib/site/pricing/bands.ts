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

const lastEditor = (band: Band): number => (band.to === Infinity ? MAX_EDITORS : band.to);

export type KnobPlace = { column: number; within: number };

export function knobAt(editors: number): KnobPlace {
  const column = BANDS.indexOf(bandOf(editors));
  const band = BANDS[column];

  if (band.from === lastEditor(band)) {
    return { column, within: 1 };
  }

  return { column, within: (editors - band.from) / (lastEditor(band) - band.from) };
}

export function editorsAt(column: number, within: number): number {
  const band = BANDS[column];

  return Math.round(band.from + within * (lastEditor(band) - band.from));
}

export function bandFill(band: Band, editors: number): number {
  const knob = knobAt(editors);
  const column = BANDS.indexOf(band);

  if (column === knob.column) {
    return knob.within;
  }

  return column < knob.column ? 1 : 0;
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
