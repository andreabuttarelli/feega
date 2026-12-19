import { ANNUAL_SAVING_PERCENT, CloudInterval } from './prices';

export type EditorBand = { first: number; last: number; perMonth: number };

export const EDITOR_BANDS: readonly EditorBand[] = [
  { first: 1, last: 1, perMonth: 0 },
  { first: 2, last: 3, perMonth: 15 },
  { first: 4, last: 10, perMonth: 13 },
  { first: 11, last: 25, perMonth: 11 },
  { first: 26, last: Infinity, perMonth: 9 }
];

export type BandLine = { first: number; last: number | null; count: number; perEditor: number; subtotal: number };

const CENTS_PER_UNIT = 100;
const MONTHS_PER_YEAR = 12;
const PERCENT = 100;

const editorsIn = (band: EditorBand, editors: number): number => Math.max(0, Math.min(editors, band.last) - band.first + 1);

export function unitCents(band: EditorBand, interval: CloudInterval): number {
  const monthly = band.perMonth * CENTS_PER_UNIT;

  return interval === CloudInterval.Annual ? (monthly * MONTHS_PER_YEAR * (PERCENT - ANNUAL_SAVING_PERCENT)) / PERCENT : monthly;
}

export function bandLines(editors: number, interval: CloudInterval): BandLine[] {
  return EDITOR_BANDS.map((band) => {
    const count = editorsIn(band, editors);
    const perEditor = unitCents(band, interval) / CENTS_PER_UNIT;

    return { first: band.first, last: Number.isFinite(band.last) ? band.last : null, count, perEditor, subtotal: count * perEditor };
  }).filter((line) => line.count > 0);
}

export const editorsTotal = (editors: number, interval: CloudInterval): number => bandLines(editors, interval).reduce((total, line) => total + line.subtotal, 0);
