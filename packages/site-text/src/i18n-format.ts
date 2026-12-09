export enum FormatLibrary {
  IntlNumber = 'Intl.NumberFormat',
  IntlDate = 'Intl.DateTimeFormat',
  ToLocale = 'toLocaleString',
  DateFns = 'date-fns',
  NextIntl = 'next-intl'
}

export enum FormatKind {
  Number = 'number',
  Currency = 'currency',
  Percent = 'percent',
  Date = 'date'
}

export enum Outcome {
  NotFormat = 'not-format',
  Literal = 'literal',
  Locked = 'locked'
}

enum Value {
  Number = 'number',
  Date = 'date'
}

export type Format = { library: FormatLibrary; kind: FormatKind; locale: string | null; currency: string | null; value: string; options: Record<string, string> };

export type FormatEdit = { value?: string; currency?: string; options?: Record<string, string> };

export type Formatted = { outcome: Outcome.NotFormat } | { outcome: Outcome.Literal; format: Format } | { outcome: Outcome.Locked; hint: string };

type Splice = { start: number; end: number; text: string };

export type Rewritten = { ok: true; inner: string } | { ok: false; reason: string };

type Rule = { library: FormatLibrary; value: Value; kind: FormatKind; pattern: (value: string) => string };

const NUMBER_LITERAL = String.raw`\(?\s*(?<value>-?\d[\d_]*(?:\.\d+)?)\s*\)?`;
const DATE_LITERAL = String.raw`new\s+Date\(\s*(?<vq>['"])(?<value>[^'"]+)\k<vq>\s*\)`;
const ANYTHING = String.raw`(?<value>[^,]+?)`;
const LOCALE = String.raw`(?:(?<lq>['"])(?<locale>[\w-]+)\k<lq>|(?<localeVar>[A-Za-z_$][\w$.]*(?:\(\))?))`;
const OPTIONS = String.raw`(?:\s*,\s*(?<options>\{[^{}]*\}))?`;

const VALUES: Record<Value, { literal: string; word: string }> = {
  [Value.Number]: { literal: NUMBER_LITERAL, word: 'number' },
  [Value.Date]: { literal: DATE_LITERAL, word: 'date' }
};

const intl = (type: string) => (value: string) => String.raw`^new\s+Intl\.${type}\(\s*${LOCALE}${OPTIONS}\s*\)\.format\(\s*${value}\s*\)$`;
const toLocale = (method: string) => (value: string) => String.raw`^${value}\.${method}\(\s*(?:${LOCALE})?${OPTIONS}\s*\)$`;
const nextIntl = (method: string) => (value: string) => String.raw`^\w+\.${method}\(\s*${value}${OPTIONS}\s*\)$`;
const dateFns = (value: string) => String.raw`^format\(\s*${value}\s*,\s*(?<pq>['"])(?<pattern>[^'"]*)\k<pq>\s*(?:,\s*\{\s*locale:\s*(?<localeVar>\w+)\s*\})?\s*\)$`;

export const RULES: Rule[] = [
  { library: FormatLibrary.IntlNumber, value: Value.Number, kind: FormatKind.Number, pattern: intl('NumberFormat') },
  { library: FormatLibrary.IntlDate, value: Value.Date, kind: FormatKind.Date, pattern: intl('DateTimeFormat') },
  { library: FormatLibrary.ToLocale, value: Value.Number, kind: FormatKind.Number, pattern: toLocale('toLocaleString') },
  { library: FormatLibrary.ToLocale, value: Value.Date, kind: FormatKind.Date, pattern: toLocale('toLocale(?:Date|Time)?String') },
  { library: FormatLibrary.DateFns, value: Value.Date, kind: FormatKind.Date, pattern: dateFns },
  { library: FormatLibrary.NextIntl, value: Value.Number, kind: FormatKind.Number, pattern: nextIntl('number') },
  { library: FormatLibrary.NextIntl, value: Value.Date, kind: FormatKind.Date, pattern: nextIntl('dateTime') }
];

const KIND_WORDS: Record<FormatKind, string> = {
  [FormatKind.Number]: 'number',
  [FormatKind.Currency]: 'price',
  [FormatKind.Percent]: 'percent',
  [FormatKind.Date]: 'date'
};

const STYLE_KINDS: Record<string, FormatKind> = { currency: FormatKind.Currency, percent: FormatKind.Percent };
const CURRENCY_CODE = /^[A-Z]{3}$/;
const OPTION_PAIR = /(?<key>[A-Za-z]\w*)\s*:\s*(?:(?<q>['"])(?<text>[^'"]*)\k<q>|(?<plain>[\w.-]+))/g;
const BRACES = /^\s*\{([\s\S]*)\}\s*$/;

export function optionsOf(object: string | undefined): Record<string, string> {
  return Object.fromEntries([...(object ?? '').matchAll(OPTION_PAIR)].map((found) => [found.groups!.key, found.groups!.text ?? found.groups!.plain]));
}

const bodyOf = (inner: string): string | null => {
  const found = BRACES.exec(inner);
  const body = found?.[1].trim() ?? null;

  return body && !body.startsWith('{') ? body : null;
};

const exec = (rule: Rule, value: string, body: string) => new RegExp(rule.pattern(value), 'd').exec(body);

function kindOf(rule: Rule, options: Record<string, string>): FormatKind {
  return rule.value === Value.Number ? (STYLE_KINDS[options.style] ?? rule.kind) : rule.kind;
}

function lockedHint(rule: Rule, body: string): string {
  const found = exec(rule, ANYTHING, body);
  const source = found?.groups?.value.trim() ?? '';

  return `This ${VALUES[rule.value].word} comes from \`${source}\`. Edit it where it is defined`;
}

export function formatOf(inner: string): Formatted {
  const body = bodyOf(inner);
  if (!body) {
    return { outcome: Outcome.NotFormat };
  }
  for (const rule of RULES) {
    const found = exec(rule, VALUES[rule.value].literal, body);
    if (found?.groups) {
      const options: Record<string, string> = { ...optionsOf(found.groups.options), ...(found.groups.pattern !== undefined && { pattern: found.groups.pattern }) };
      const currency = options.currency ?? null;
      const writtenCurrency = /currency\s*:\s*['"]/.test(found.groups.options ?? '');
      if (options.style === 'currency' && !writtenCurrency) {
        return { outcome: Outcome.Locked, hint: `The currency comes from \`${options.currency}\`. Edit it where it is defined` };
      }

      return { outcome: Outcome.Literal, format: { library: rule.library, kind: kindOf(rule, options), locale: found.groups.locale ?? (found.groups.localeVar && rule.library === FormatLibrary.DateFns ? found.groups.localeVar : null), currency, value: found.groups.value, options } };
    }
  }
  for (const rule of RULES) {
    if (exec(rule, ANYTHING, body)) {
      return { outcome: Outcome.Locked, hint: lockedHint(rule, body) };
    }
  }

  return { outcome: Outcome.NotFormat };
}

export function describeFormat(format: Format, active: string | null): string {
  const parts = [KIND_WORDS[format.kind], format.currency, format.locale ?? active];

  return parts.filter(Boolean).join(' · ');
}

const NOT_NUMBER = 'Type a number';
const NOT_DATE = 'Type a date like 2026-12-09';
const NOT_CURRENCY = 'Use a three-letter currency code like EUR';
const LOCKED = 'This value is not written in the code. Edit it where it is defined';
const EMPTY_OBJECT = '{}';
const OPTION_CONFLICT = 'Cannot read these options';

function quoted(value: string): string {
  return `'${value.replace(/'/g, "\\'")}'`;
}

function optionSpan(options: string, key: string): Splice | null {
  const found = new RegExp(String.raw`${key}\s*:\s*(['"])([^'"]*)\1`, 'd').exec(options);
  const at = found?.indices?.[2];

  return found && at ? { start: at[0], end: at[1], text: found[2] } : null;
}

function withOption(object: string, key: string, value: string): string {
  const span = optionSpan(object, key);
  if (span) {
    return object.slice(0, span.start) + value + object.slice(span.end);
  }
  const body = object.slice(1, -1).trim();

  return body ? `{ ${body}, ${key}: ${quoted(value)} }` : `{ ${key}: ${quoted(value)} }`;
}

function valueError(rule: Rule, value: string): string | null {
  if (rule.value === Value.Number) {
    return Number.isFinite(Number(value)) && value.trim() !== '' ? null : NOT_NUMBER;
  }

  return Number.isNaN(Date.parse(value)) ? NOT_DATE : null;
}

function located(inner: string): { rule: Rule; body: string; offset: number; groups: Record<string, [number, number]>; found: RegExpExecArray } | null {
  const braces = /\{([\s\S]*)\}\s*$/.exec(inner);
  const body = bodyOf(inner);
  if (!braces || !body) {
    return null;
  }
  const offset = inner.indexOf(body);
  for (const rule of RULES) {
    const found = exec(rule, VALUES[rule.value].literal, body);
    if (found?.indices?.groups) {
      return { rule, body, offset, groups: found.indices.groups as unknown as Record<string, [number, number]>, found };
    }
  }

  return null;
}

export function rewriteFormat(inner: string, edit: FormatEdit): Rewritten {
  const at = located(inner);
  if (!at || formatOf(inner).outcome !== Outcome.Literal) {
    return { ok: false, reason: LOCKED };
  }
  const splices: Splice[] = [];
  const valueAt = at.groups.value;
  if (edit.value !== undefined) {
    const refusal = valueError(at.rule, edit.value);
    if (refusal) {
      return { ok: false, reason: refusal };
    }
    splices.push({ start: at.offset + valueAt[0], end: at.offset + valueAt[1], text: edit.value });
  }
  const options: Record<string, string> = { ...edit.options, ...(edit.currency !== undefined && { currency: edit.currency }) };
  if (edit.currency !== undefined && !CURRENCY_CODE.test(edit.currency)) {
    return { ok: false, reason: NOT_CURRENCY };
  }
  const object = at.found.groups?.options;
  const patternAt = at.groups.pattern;
  const { pattern, ...objectOptions } = options;
  if (pattern !== undefined && patternAt) {
    splices.push({ start: at.offset + patternAt[0], end: at.offset + patternAt[1], text: pattern });
  }
  if (Object.keys(objectOptions).length) {
    const next = Object.entries(objectOptions).reduce((current, [key, value]) => withOption(current, key, value), object ?? EMPTY_OBJECT);
    const optionsAt = at.groups.options;
    if (object !== undefined && !optionsAt) {
      return { ok: false, reason: OPTION_CONFLICT };
    }
    splices.push(optionsAt ? { start: at.offset + optionsAt[0], end: at.offset + optionsAt[1], text: next } : { start: at.offset + at.body.lastIndexOf(')'), end: at.offset + at.body.lastIndexOf(')'), text: `, ${next}` });
  }
  const done = splices.sort((a, b) => b.start - a.start).reduce((text, splice) => text.slice(0, splice.start) + splice.text + text.slice(splice.end), inner);

  return { ok: true, inner: done };
}
