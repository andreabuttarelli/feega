import { fieldsOf, setField } from '@feega/md-collections/frontmatter';
import { FieldType, isOpaque, isRows, type Collection, type CollectionView, type Entry, type Field, type Row, type Value } from '@feega/md-collections/types';
import { inferFields } from '@feega/md-collections/infer';

export enum Order {
  Newest = 'newest',
  Oldest = 'oldest',
  Title = 'title'
}

export enum Saving {
  Idle = 'idle',
  Pending = 'pending',
  Saved = 'saved',
  Failed = 'failed'
}

export const ORDER_LABEL: Record<Order, string> = { [Order.Newest]: 'Newest', [Order.Oldest]: 'Oldest', [Order.Title]: 'Title' };

const ORDERS: Record<Order, (a: Entry, b: Entry) => number> = {
  [Order.Newest]: (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title),
  [Order.Oldest]: (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  [Order.Title]: (a, b) => a.title.localeCompare(b.title)
};

export function shown(entries: Entry[], query: string, order: Order): Entry[] {
  const needle = query.trim().toLowerCase();
  const found = needle ? entries.filter((entry) => `${entry.title} ${entry.slug}`.toLowerCase().includes(needle)) : entries;

  return [...found].sort(ORDERS[order]);
}

export const firstLocale = (collection: Collection): string | null => collection.locales[0]?.code ?? null;

export const entriesIn = (collection: Collection, entries: Entry[], locale: string | null): Entry[] => (collection.locales.length > 0 ? entries.filter((entry) => entry.locale === locale) : entries);

export const countOf = (collection: CollectionView): number => entriesIn(collection, collection.entries, firstLocale(collection)).length;

export const previewPath = (route: string | null, slug: string): string | null => (route ? route.replace('{slug}', slug) : null);

export function fieldsFor(collection: Collection, text: string): Field[] {
  const known = new Set(collection.fields.map((field) => field.key));
  const extra = inferFields([text]).filter((field) => !known.has(field.key));
  const values = fieldsOf(text);

  return [...collection.fields, ...extra].map((field) => (isRows(values[field.key]) ? { ...field, type: FieldType.Rows } : field));
}

const NEW_ROW_KEYS = ['title', 'url'];

export function setCell(rows: Row[], at: number, key: string, raw: string): Row[] {
  const was = rows[at][key];
  const next = typeof was === 'number' && raw.trim() !== '' && Number.isFinite(Number(raw)) ? Number(raw) : raw;

  return rows.map((row, index) => (index === at ? { ...row, [key]: next } : row));
}

export function addRow(rows: Row[]): Row[] {
  const keys = rows[0] ? Object.keys(rows[0]) : NEW_ROW_KEYS;

  return [...rows, Object.fromEntries(keys.map((key) => [key, '']))];
}

export const dropRow = (rows: Row[], at: number): Row[] => rows.filter((_, index) => index !== at);

export function moveRow(rows: Row[], at: number, by: number): Row[] {
  const to = at + by;
  if (to < 0 || to >= rows.length) {
    return rows;
  }
  const next = [...rows];
  [next[at], next[to]] = [next[to], next[at]];

  return next;
}

export const valueOf = (text: string, key: string): Value | undefined => fieldsOf(text)[key];

export const applyField = (text: string, key: string, value: Exclude<Value, { raw: string }>): string => setField(text, key, value);

export type DraftControl = { key: string; inverted: boolean; on: boolean };

export function draftControl(collection: Collection, text: string): DraftControl | null {
  const values = fieldsOf(text);
  const declared = collection.fields.some((field) => field.key === 'draft' && field.type === FieldType.Boolean);

  if (declared || typeof values.draft === 'boolean') {
    return { key: 'draft', inverted: false, on: values.draft === true };
  }

  return typeof values.published === 'boolean' ? { key: 'published', inverted: true, on: values.published === false } : null;
}

export const withDraft = (text: string, control: DraftControl, on: boolean): string => setField(text, control.key, control.inverted ? !on : on);

export { isOpaque };
