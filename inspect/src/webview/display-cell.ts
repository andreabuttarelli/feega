import { Color, DisplayKind, type Align, type Display } from '../host/data/display-spec';

export enum CellView {
  Text = 'text',
  Chip = 'chip',
  Check = 'check',
  Link = 'link',
  Initials = 'initials',
  Bar = 'bar'
}

export enum EditorKind {
  Text = 'text',
  Number = 'number',
  Date = 'date',
  Toggle = 'toggle',
  Select = 'select'
}

export type Cell =
  | { kind: CellView.Text; text: string; align?: Align; mono?: boolean; tooltip?: string }
  | { kind: CellView.Chip; text: string; color: Color }
  | { kind: CellView.Check; on: boolean; text: string }
  | { kind: CellView.Link; href: string; text: string }
  | { kind: CellView.Initials; text: string; name: string }
  | { kind: CellView.Bar; share: number; text: string };

export type Editor = { kind: EditorKind.Text } | { kind: EditorKind.Number } | { kind: EditorKind.Date } | { kind: EditorKind.Toggle } | { kind: EditorKind.Select; options: string[] };

const LOCALE = 'en-US';
const EMPTY = '–';
const LONG_TEXT_CHARS = 120;
const INITIALS = 2;
const PERCENT = 100;
const WEB = new Set(['http:', 'https:']);

const SECOND = 1000;
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1]
];

const plain = (text: string, extra: { align?: Align; mono?: boolean; tooltip?: string } = {}): Cell => ({ kind: CellView.Text, text, ...extra });

const asText = (value: unknown): string => (typeof value === 'string' ? value : String(value));

const numeric = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const timeOf = (value: unknown): number | null => {
  const time = typeof value === 'string' || typeof value === 'number' ? Date.parse(String(value).replace(' ', 'T')) : Number.NaN;

  return Number.isNaN(time) ? null : time;
};

const webUrl = (value: string): URL | null => {
  try {
    const url = new URL(value);

    return WEB.has(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter((part) => /\p{L}/u.test(part))
    .slice(0, INITIALS)
    .map((part) => part.match(/\p{L}/u)?.[0].toUpperCase() ?? '')
    .join('');

const number = (decimals: number | undefined, value: number, extra: Intl.NumberFormatOptions = {}): string =>
  new Intl.NumberFormat(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals ?? 20, ...extra }).format(value);

function relative(value: unknown, now: number): Cell {
  const time = timeOf(value);
  if (time === null) {
    return plain(asText(value));
  }
  const seconds = Math.round((time - now) / SECOND);
  const [unit, size] = UNITS.find(([, size]) => Math.abs(seconds) >= size) ?? UNITS[UNITS.length - 1];

  return plain(new Intl.RelativeTimeFormat(LOCALE, { numeric: 'always' }).format(Math.trunc(seconds / size), unit));
}


const DRAWERS: Record<DisplayKind, (display: Display, value: unknown, now: number) => Cell> = {
  [DisplayKind.Enum]: (display, value) => {
    const values = 'values' in display ? display.values : {};
    const known = values[asText(value)];

    return { kind: CellView.Chip, text: known?.label ?? asText(value), color: known?.color ?? Color.Gray };
  },
  [DisplayKind.Badge]: (_, value) => ({ kind: CellView.Chip, text: asText(value), color: Color.Gray }),
  [DisplayKind.Boolean]: (_, value) => ({ kind: CellView.Check, on: value === true, text: value === true ? 'Yes' : 'No' }),
  [DisplayKind.Number]: (display, value) => {
    const n = numeric(value);
    const unit = 'unit' in display && display.unit ? ` ${display.unit}` : '';

    return n === null ? plain(asText(value)) : plain(`${number('decimals' in display ? display.decimals : undefined, n)}${unit}`, { align: 'right' });
  },
  [DisplayKind.Currency]: (display, value) => {
    const n = numeric(value);
    if (n === null || !('code' in display)) {
      return plain(asText(value));
    }
    const decimals = 'decimals' in display ? display.decimals : undefined;

    return plain(new Intl.NumberFormat(LOCALE, { style: 'currency', currency: display.code, ...(decimals !== undefined && { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) }).format(n), { align: 'right' });
  },
  [DisplayKind.Percent]: (display, value) => {
    const n = numeric(value);

    return n === null ? plain(asText(value)) : plain(number('decimals' in display ? display.decimals : 0, n * PERCENT) + '%', { align: 'right' });
  },
  [DisplayKind.Date]: (_, value) => {
    const time = timeOf(value);

    return time === null ? plain(asText(value)) : plain(new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: 'UTC' }).format(time));
  },
  [DisplayKind.Relative]: (_, value, now) => relative(value, now),
  [DisplayKind.Link]: (display, value) => {
    const url = typeof value === 'string' ? webUrl(value) : null;
    const label = 'label' in display ? display.label : undefined;

    return url ? { kind: CellView.Link, href: url.href, text: label ?? asText(value) } : plain(asText(value));
  },
  [DisplayKind.Avatar]: (_, value) => ({ kind: CellView.Initials, text: initialsOf(asText(value)), name: asText(value) }),
  [DisplayKind.Progress]: (_, value) => {
    const share = Math.min(1, Math.max(0, numeric(value) ?? 0));

    return { kind: CellView.Bar, share, text: `${Math.round(share * PERCENT)}%` };
  },
  [DisplayKind.Code]: (_, value) => plain(asText(value), { mono: true }),
  [DisplayKind.LongText]: (_, value) => {
    const full = asText(value);

    return plain(full.length > LONG_TEXT_CHARS ? `${full.slice(0, LONG_TEXT_CHARS)}…` : full, { tooltip: full });
  }
};

const PLAIN_BOOLEAN: Display = { kind: DisplayKind.Boolean };

export function cellView(display: Display | undefined, value: unknown, now: number): Cell {
  if (value === null || value === undefined || value === '') {
    return plain(EMPTY);
  }

  const shown = display ?? (typeof value === 'boolean' ? PLAIN_BOOLEAN : undefined);

  return shown ? DRAWERS[shown.kind](shown, value, now) : plain(asText(value));
}

const EDITORS: Partial<Record<DisplayKind, (display: Display) => Editor>> = {
  [DisplayKind.Enum]: (display) => ({ kind: EditorKind.Select, options: 'values' in display ? Object.keys(display.values) : [] }),
  [DisplayKind.Boolean]: () => ({ kind: EditorKind.Toggle }),
  [DisplayKind.Number]: () => ({ kind: EditorKind.Number }),
  [DisplayKind.Currency]: () => ({ kind: EditorKind.Number }),
  [DisplayKind.Percent]: () => ({ kind: EditorKind.Number }),
  [DisplayKind.Progress]: () => ({ kind: EditorKind.Number }),
  [DisplayKind.Date]: () => ({ kind: EditorKind.Date })
};

const BY_TYPE: Record<string, Editor> = { number: { kind: EditorKind.Number }, boolean: { kind: EditorKind.Toggle }, date: { kind: EditorKind.Date } };

export const editorOf = (display: Display | undefined, columnType: string): Editor => (display && EDITORS[display.kind]?.(display)) || BY_TYPE[columnType] || { kind: EditorKind.Text };
