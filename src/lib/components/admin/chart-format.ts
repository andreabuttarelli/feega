import { money } from '$lib/admin/money';

export type SeriesKind = 'count' | 'percent' | 'money' | 'duration';
export type XUnit = 'day' | 'week' | 'minute';
export type Swatch = 'bar' | 'line' | 'dot' | 'none';
export type TipRow = { swatch: Swatch; label: string; value: string };
export type Tip = { title: string; rows: TipRow[] };

type Formats = { axis: (value: number, currency: string) => string; full: (value: number, currency: string) => string };

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const FULL = 100;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MINUTES_AGO = /^-(\d+)m$/;

const grouped = new Intl.NumberFormat('en');

function duration(seconds: number) {
  const hours = Math.floor(seconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((seconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const rest = Math.round(seconds % SECONDS_PER_MINUTE);

  return [hours && `${hours}h`, minutes && `${minutes}m`, rest && `${rest}s`].filter(Boolean).join(' ') || '0s';
}

const SERIES_FORMATS: Record<SeriesKind, Formats> = {
  count: { axis: (value) => String(value), full: (value) => grouped.format(value) },
  percent: { axis: (value) => `${value}%`, full: (value) => `${value}%` },
  money: { axis: money, full: money },
  duration: { axis: duration, full: duration }
};

export const axisText = (kind: SeriesKind, value: number, currency = 'eur') => SERIES_FORMATS[kind].axis(value, currency);
export const seriesText = (kind: SeriesKind, value: number, currency = 'eur') => SERIES_FORMATS[kind].full(value, currency);

function dateOf(day: string) {
  return ISO_DAY.test(day) ? new Date(`${day}T00:00:00Z`) : null;
}

const dayMonth = (date: Date) => `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;

const X_LABELS: Record<XUnit, (label: string, partial: boolean) => string> = {
  day(label) {
    const date = dateOf(label);

    return date ? `${DAYS[date.getUTCDay()]} ${dayMonth(date)} ${date.getUTCFullYear()}` : label;
  },
  week(label, partial) {
    const date = dateOf(label);

    if (!date) {
      return label;
    }

    return `Week of ${dayMonth(date)}${partial ? ', partial' : ''}`;
  },
  minute(label) {
    const ago = Number(label.match(MINUTES_AGO)?.[1]);

    if (Number.isNaN(ago)) {
      return label;
    }

    return ago === 0 ? 'This minute' : `${ago} minute${ago === 1 ? '' : 's'} ago`;
  }
};

export const xLabel = (unit: XUnit, label: string, partial: boolean) => X_LABELS[unit](label, partial);

export function retentionTip(point: { day: number; eligible: number; retained: number; rate: number }): Tip {
  return {
    title: `D${point.day}`,
    rows: [
      { swatch: 'dot', label: 'Retained', value: seriesText('percent', point.rate) },
      { swatch: 'none', label: 'Installs', value: `${point.retained} of ${point.eligible}` }
    ]
  };
}

export function cohortCellText(cohort: { week: string; installs: number }, cell: { week: number; rate: number }) {
  const date = dateOf(cohort.week);
  const week = date ? dayMonth(date) : cohort.week;
  const active = Math.round((cell.rate / FULL) * cohort.installs);

  return `Cohort week ${week}, +${cell.week} week${cell.week === 1 ? '' : 's'}: ${active} of ${cohort.installs} installs (${cell.rate}%)`;
}

type ErrorDay = { day: string; total: number; byClass: Record<string, number>; inOther: Record<string, number> };

const OTHER = 'other';
const NESTED = '  ';

export function errorsTip(day: ErrorDay, classes: string[]): Tip {
  const rows = classes.filter((name) => day.byClass[name]).flatMap((name): TipRow[] => [
    { swatch: 'none', label: name, value: String(day.byClass[name]) },
    ...(name === OTHER ? Object.entries(day.inOther).map(([inner, count]): TipRow => ({ swatch: 'none', label: `${NESTED}${inner}`, value: String(count) })) : [])
  ]);

  return { title: xLabel('day', day.day, false), rows: [...rows, { swatch: 'none', label: 'Total', value: String(day.total) }] };
}
