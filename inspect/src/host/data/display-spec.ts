import { bad, good, isRecord, list, oneOf, type Parsed, type Raw } from './spec-kit';

export enum Color {
  Gray = 'gray',
  Orange = 'orange',
  Blue = 'blue',
  Green = 'green',
  Red = 'red',
  Yellow = 'yellow'
}

export enum DisplayKind {
  Enum = 'enum',
  Badge = 'badge',
  Boolean = 'boolean',
  Number = 'number',
  Currency = 'currency',
  Percent = 'percent',
  Date = 'date',
  Relative = 'relative',
  Link = 'link',
  Avatar = 'avatar',
  Progress = 'progress',
  Code = 'code',
  LongText = 'longtext'
}

export type Align = 'left' | 'right' | 'center';
export type Width = 'narrow' | 'medium' | 'wide';

export type Hint = { align?: Align; width?: Width };

export type EnumValue = { label?: string; color: Color };

export type Display = Hint &
  (
    | { kind: DisplayKind.Enum; values: Record<string, EnumValue> }
    | { kind: DisplayKind.Number; decimals?: number; unit?: string }
    | { kind: DisplayKind.Currency; code: string; decimals?: number }
    | { kind: DisplayKind.Percent; decimals?: number }
    | { kind: DisplayKind.Link; label?: string }
    | { kind: Exclude<DisplayKind, DisplayKind.Enum | DisplayKind.Number | DisplayKind.Currency | DisplayKind.Percent | DisplayKind.Link> }
  );

const COLORS = Object.values(Color);
const KINDS = Object.values(DisplayKind);
const ALIGNS: Align[] = ['left', 'right', 'center'];
const WIDTHS: Width[] = ['narrow', 'medium', 'wide'];
const CURRENCY = /^[A-Z]{3}$/;
const MAX_DECIMALS = 8;
const MAX_VALUES = 50;
const MAX_TEXT = 40;

const ALLOWED: Record<DisplayKind, string[]> = {
  [DisplayKind.Enum]: ['values'],
  [DisplayKind.Badge]: [],
  [DisplayKind.Boolean]: [],
  [DisplayKind.Number]: ['decimals', 'unit'],
  [DisplayKind.Currency]: ['code', 'decimals'],
  [DisplayKind.Percent]: ['decimals'],
  [DisplayKind.Date]: [],
  [DisplayKind.Relative]: [],
  [DisplayKind.Link]: ['label'],
  [DisplayKind.Avatar]: [],
  [DisplayKind.Progress]: [],
  [DisplayKind.Code]: [],
  [DisplayKind.LongText]: []
};

const HINTS = ['kind', 'align', 'width'];

const shortText = (value: unknown): string | undefined => (typeof value === 'string' && value && value.length <= MAX_TEXT ? value : undefined);

function decimalsOf(raw: Raw, at: string): Parsed<number | undefined> {
  if (raw.decimals === undefined) {
    return good(undefined);
  }

  return Number.isInteger(raw.decimals) && (raw.decimals as number) >= 0 && (raw.decimals as number) <= MAX_DECIMALS ? good(raw.decimals as number) : bad(`${at}.decimals must be a whole number from 0 to ${MAX_DECIMALS}`);
}

function enumValues(raw: unknown, at: string): Parsed<Record<string, EnumValue>> {
  if (!isRecord(raw) || !Object.keys(raw).length || Object.keys(raw).length > MAX_VALUES) {
    return bad(`${at}.values must map each value to { label?, color }, up to ${MAX_VALUES} values`);
  }
  const values: Record<string, EnumValue> = {};
  for (const [name, one] of Object.entries(raw)) {
    const here = `${at}.values.${name}`;
    const color = isRecord(one) ? oneOf(COLORS, one.color) : undefined;
    if (!isRecord(one) || !color) {
      return bad(`${here}.color must be one of ${list(COLORS)}`);
    }
    const stray = Object.keys(one).find((key) => key !== 'color' && key !== 'label');
    if (stray) {
      return bad(`${here}.${stray} is not allowed. A value has a label and a colour from the palette`);
    }
    const label = one.label === undefined ? undefined : shortText(one.label);
    if (one.label !== undefined && !label) {
      return bad(`${here}.label must be short text`);
    }
    values[name] = { ...(label && { label }), color };
  }

  return good(values);
}

function parseOne(raw: unknown, at: string): Parsed<Display> {
  if (!isRecord(raw)) {
    return bad(`${at} must be { kind, ... }`);
  }
  const kind = oneOf(KINDS, raw.kind);
  if (!kind) {
    return bad(`${at}.kind must be one of ${list(KINDS)}`);
  }
  const stray = Object.keys(raw).find((key) => ![...HINTS, ...ALLOWED[kind]].includes(key));
  if (stray) {
    return bad(`${at}.${stray} is not allowed on ${kind}. A display is a choice from a fixed list, never css, html or a script`);
  }
  const hint: Hint = {};
  if (raw.align !== undefined) {
    const align = oneOf(ALIGNS, raw.align);
    if (!align) {
      return bad(`${at}.align must be ${list(ALIGNS)}`);
    }
    hint.align = align;
  }
  if (raw.width !== undefined) {
    const width = oneOf(WIDTHS, raw.width);
    if (!width) {
      return bad(`${at}.width must be ${list(WIDTHS)}`);
    }
    hint.width = width;
  }
  const decimals = decimalsOf(raw, at);
  if (!decimals.ok) {
    return decimals;
  }
  const extra: Record<string, unknown> = {};
  if (kind === DisplayKind.Enum) {
    const values = enumValues(raw.values, at);
    if (!values.ok) {
      return values;
    }
    extra.values = values.value;
  }
  if (kind === DisplayKind.Currency) {
    if (typeof raw.code !== 'string' || !CURRENCY.test(raw.code)) {
      return bad(`${at}.code must be a currency code such as EUR or USD`);
    }
    extra.code = raw.code;
  }
  if (kind === DisplayKind.Number && raw.unit !== undefined) {
    const unit = shortText(raw.unit);
    if (!unit) {
      return bad(`${at}.unit must be short text`);
    }
    extra.unit = unit;
  }
  if (kind === DisplayKind.Link && raw.label !== undefined) {
    const label = shortText(raw.label);
    if (!label) {
      return bad(`${at}.label must be short text`);
    }
    extra.label = label;
  }
  if (decimals.value !== undefined) {
    extra.decimals = decimals.value;
  }

  return good({ kind, ...extra, ...hint } as Display);
}

export function parseDisplays(raw: unknown, at: string): Parsed<Record<string, Display> | undefined> {
  if (raw === undefined) {
    return good(undefined);
  }
  if (!isRecord(raw)) {
    return bad(`${at} must map column names to { kind, ... }`);
  }
  const displays: Record<string, Display> = {};
  for (const [column, one] of Object.entries(raw)) {
    const parsed = parseOne(one, `${at}.${column}`);
    if (!parsed.ok) {
      return parsed;
    }
    displays[column] = parsed.value;
  }

  return good(displays);
}
