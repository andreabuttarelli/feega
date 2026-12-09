import { messageFiles, localesOf, type MessageFile, type ProjectFiles } from './i18n-files';
import { Library, NamespaceUse, RULES } from './i18n-library';
import { entriesOf, insertValue, isNested, setValue } from './i18n-json';
import { Outcome, writeTranslation, type Change, type Found, type Written } from './i18n-resolve';
import { hasTokens, sameTokens } from './i18n-template';

export type Cell = { file: string | null; key: string; value: string | null };

export type Row = { id: string; key: string; group: string; cells: Record<string, Cell> };

export type Table = { locales: string[]; rows: Row[] };

export type CellWrite = { row: string; locale: string; value: string };

const SCHEMA_KEY = /^\$/;
const NAMESPACE_SEPARATOR = ':';
const ID_SEPARATOR = '|';
const NO_GROUP = '';
const NO_FILE = 'No message file for this language';
const NO_ROW = 'This key is no longer in the message files';
const EMPTY = 'The text is empty';
const KEEP_TOKENS = 'Keep the {placeholders} as they are';
const GONE = 'The translation changed in the file. Reload and try again';

type Source = { file: MessageFile; entries: Map<string, string> };

const fileUsesNamespace = (file: MessageFile) => RULES.find((rule) => rule.library === file.library)?.namespace === NamespaceUse.File && file.namespace !== null;

function sourceOf(file: MessageFile, files: ProjectFiles): Source {
  const text = files.read(file.path);
  const entries = new Map((text === null ? [] : entriesOf(text)).filter((entry) => !SCHEMA_KEY.test(entry.key)).map((entry) => [entry.key, entry.value] as const));

  return { file, entries };
}

const idOf = (namespace: string | null, key: string) => [namespace ?? NO_GROUP, key].join(ID_SEPARATOR);

function orderedLocales(found: MessageFile[], defaultLocale: string | null): string[] {
  const all = localesOf(found);

  return defaultLocale && all.includes(defaultLocale) ? [defaultLocale, ...all.filter((locale) => locale !== defaultLocale)] : all;
}

function labelOf(file: MessageFile, key: string): { key: string; group: string } {
  if (fileUsesNamespace(file)) {
    return { key: `${file.namespace}${NAMESPACE_SEPARATOR}${key}`, group: file.namespace! };
  }
  const dot = key.indexOf('.');

  return { key, group: dot < 0 ? NO_GROUP : key.slice(0, dot) };
}

function distinct(found: MessageFile[]): MessageFile[] {
  const byPath = new Map<string, MessageFile>();
  for (const file of found) {
    const known = byPath.get(file.path);
    byPath.set(file.path, known && (known.namespace !== null || file.namespace === null) ? known : file);
  }

  return [...byPath.values()];
}

export function tableOf(files: ProjectFiles, defaultLocale: string | null): Table {
  const found = distinct(messageFiles(files));
  const locales = orderedLocales(found, defaultLocale);
  const sources = locales.flatMap((locale) => found.filter((file) => file.locale === locale).map((file) => sourceOf(file, files)));
  const rows = new Map<string, Row>();
  for (const { file, entries } of sources) {
    for (const [key, value] of entries) {
      const id = idOf(file.namespace, key);
      const row = rows.get(id) ?? { id, ...labelOf(file, key), cells: {} };
      row.cells[file.locale] = { file: file.path, key, value };
      rows.set(id, row);
    }
  }
  const complete = [...rows.values()].map((row) => ({ ...row, cells: Object.fromEntries(locales.map((locale) => [locale, row.cells[locale] ?? absent(row, locale, found)])) }));

  return { locales, rows: complete };
}

function absent(row: Row, locale: string, found: MessageFile[]): Cell {
  const [namespace, ...rest] = row.id.split(ID_SEPARATOR);
  const key = rest.join(ID_SEPARATOR);
  const file = found.find((one) => one.locale === locale && (one.namespace ?? NO_GROUP) === namespace);

  return { file: file?.path ?? null, key, value: null };
}

const blank = (value: string | null): value is null => value === null || !value.trim();

export const missingLocales = (row: Row): string[] => Object.entries(row.cells).filter(([, cell]) => blank(cell.value)).map(([locale]) => locale);

function templateOf(row: Row, locale: string, locales: string[]): string | null {
  const own = row.cells[locale]?.value;
  if (!blank(own)) {
    return own;
  }

  return locales.map((other) => row.cells[other]?.value).find((value) => !blank(value) && hasTokens(value)) ?? null;
}

function founding(cell: Cell, locale: string, locales: string[]): Found {
  return { outcome: Outcome.Found, key: cell.key, locale, file: cell.file!, value: cell.value ?? '', locales, editable: true, library: Library.NextIntl };
}

export function writeCell(files: ProjectFiles, table: Table, ask: CellWrite): Written {
  const row = table.rows.find((one) => one.id === ask.row);
  if (!row) {
    return { ok: false, reason: NO_ROW };
  }
  const cell = row.cells[ask.locale];
  if (!cell?.file) {
    return { ok: false, reason: NO_FILE };
  }
  if (!ask.value.trim()) {
    return { ok: false, reason: EMPTY };
  }
  if (!blank(cell.value)) {
    return writeTranslation(founding(cell, ask.locale, table.locales), ask.value, files);
  }
  const template = templateOf(row, ask.locale, table.locales);
  if (template && !sameTokens(template, ask.value)) {
    return { ok: false, reason: KEEP_TOKENS };
  }
  if (!template && hasTokens(ask.value)) {
    return { ok: false, reason: KEEP_TOKENS };
  }
  const before = files.read(cell.file);
  const after = before === null ? null : (cell.value === null ? insertValue(before, cell.key, ask.value, nestedLike(before, files, row)) : setValue(before, cell.key, ask.value));

  return before === null || after === null ? { ok: false, reason: GONE } : { ok: true, change: { path: cell.file, before, after } satisfies Change };
}

function nestedLike(text: string, files: ProjectFiles, row: Row): boolean {
  if (isNested(text) || entriesOf(text).length) {
    return isNested(text);
  }

  return Object.values(row.cells).some((cell) => cell.file !== null && cell.value !== null && isNested(files.read(cell.file) ?? ''));
}
