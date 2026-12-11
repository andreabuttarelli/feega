import { baseOf, dirOf, isContentFile, join, slugOf } from './paths';
import { fieldsOf, setField } from './frontmatter';
import { FieldType, isOpaque, type Collection, type Entry, type Field, type Value } from './types';

const TITLE_KEYS = ['title', 'name', 'headline'];
const DATE_KEYS = ['date', 'pubDate', 'publishedAt', 'published', 'created', 'createdAt', 'publishDate'];
const DEFAULT_EXTENSION = 'md';
const FOLDER_FILE = /^(index|\+page|page)\./i;
const NEW_DRAFT_KEYS = ['draft'];

export function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'untitled';
}

const textOf = (value: Value | undefined): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

const firstOf = (fields: Record<string, Value>, keys: string[]): string => textOf(keys.map((key) => fields[key]).find((value) => textOf(value) !== ''));

function draftOf(fields: Record<string, Value>): boolean | null {
  if (typeof fields.draft === 'boolean') {
    return fields.draft;
  }

  return typeof fields.published === 'boolean' ? !fields.published : null;
}

const headingOf = (text: string): string => /^#\s+(.+)$/m.exec(text)?.[1].trim() ?? '';

export function summaryOf(path: string, text: string): Entry {
  const fields = fieldsOf(text);
  const slug = slugOf(path);

  return { path, slug, title: firstOf(fields, TITLE_KEYS) || headingOf(text) || slug, date: firstOf(fields, DATE_KEYS), draft: draftOf(fields), locale: null };
}

export const dirsOf = (collection: Collection): string[] => (collection.locales.length > 0 ? collection.locales.map((one) => one.dir) : [collection.dir]);

export const ownsPath = (collection: Collection, path: string): boolean => dirsOf(collection).some((dir) => path.startsWith(`${dir}/`));

const localeOf = (collection: Collection, path: string): string | null => collection.locales.find((one) => path.startsWith(`${one.dir}/`))?.code ?? null;

export async function entriesOf(collection: Collection, paths: string[], read: (path: string) => Promise<string>): Promise<Entry[]> {
  const own = paths.filter((path) => isContentFile(path) && ownsPath(collection, path));
  const all = await Promise.all(own.map(async (path) => ({ ...summaryOf(path, await read(path)), locale: localeOf(collection, path) })));

  return all.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

function emptyOf(field: Field): Value {
  const first = field.options?.[0];
  const byType: Record<FieldType, Value> = {
    [FieldType.Text]: '',
    [FieldType.LongText]: '',
    [FieldType.Date]: '',
    [FieldType.Boolean]: false,
    [FieldType.Number]: 0,
    [FieldType.Enum]: first ?? '',
    [FieldType.Tags]: [],
    [FieldType.Image]: '',
    [FieldType.Rows]: []
  };

  return field.fallback ?? byType[field.type];
}

function startValue(field: Field, title: string, today: string, titleKey: string): Value | undefined {
  if (field.key === titleKey) {
    return title;
  }
  if (field.type === FieldType.Date && field.required) {
    return today;
  }
  if (NEW_DRAFT_KEYS.includes(field.key) && field.type === FieldType.Boolean) {
    return true;
  }

  return field.required || field.fallback !== undefined ? emptyOf(field) : undefined;
}

const folderStyle = (siblings: string[]): boolean => siblings.filter((path) => FOLDER_FILE.test(baseOf(path))).length * 2 > siblings.length;

const extensionOf = (siblings: string[]): string => {
  const mdx = siblings.filter((path) => /\.mdx$/i.test(path)).length;

  return mdx * 2 > siblings.length ? 'mdx' : DEFAULT_EXTENSION;
};

const dirFor = (collection: Collection, locale: string | undefined): string => collection.locales.find((one) => one.code === locale)?.dir ?? collection.dir;

export function newEntry(collection: Collection, title: string, siblings: string[], today: string, locale?: string): { path: string; text: string } {
  const dir = dirFor(collection, locale);
  const own = siblings.filter((path) => isContentFile(path) && path.startsWith(`${dir}/`));
  const taken = new Set(own.map(slugOf));
  const base = slugify(title);
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) {
    slug = `${base}-${n}`;
  }

  const ext = extensionOf(own);
  const path = folderStyle(own) ? join(dir, slug, `index.${ext}`) : join(dir, `${slug}.${ext}`);
  const titleKey = (collection.fields.find((field) => TITLE_KEYS.includes(field.key)) ?? collection.fields.find((field) => field.type === FieldType.Text))?.key ?? 'title';
  const fields = collection.fields.some((field) => field.key === titleKey) ? collection.fields : [{ key: titleKey, type: FieldType.Text, required: true }, ...collection.fields];

  let text = '---\n---\n\n';
  for (const field of fields) {
    const value = startValue(field, title, today, titleKey);
    value !== undefined && !isOpaque(value) && (text = setField(text, field.key, value));
  }

  return { path, text };
}

export { dirOf };
