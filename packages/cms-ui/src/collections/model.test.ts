import { describe, expect, it } from 'vitest';
import { FieldType, Tool, type Collection, type Entry, type Row } from '@feega/md-collections/types';
import { Order, addRow, applyField, countOf, dropRow, moveRow, setCell, draftControl, entriesIn, fieldsFor, firstLocale, previewPath, shown, valueOf } from './model';

const BLOG: Collection = {
  id: 'blog',
  name: 'blog',
  tool: Tool.Astro,
  dir: 'src/content/blog',
  schema: true,
  route: '/blog/{slug}',
  locales: [],
  fields: [
    { key: 'title', type: FieldType.Text, required: true },
    { key: 'pubDate', type: FieldType.Date, required: true },
    { key: 'tags', type: FieldType.Tags, required: false }
  ]
};

const entry = (slug: string, title: string, date: string, draft: boolean | null = false): Entry => ({ path: `blog/${slug}.md`, slug, title, date, draft, locale: null });

const ENTRIES = [entry('a', 'Alpha', '2024-01-01'), entry('b', 'Beta', '2024-03-01', true), entry('c', 'Gamma post', '2024-02-01')];

describe('shown', () => {
  it('sorts newest first, oldest first or by title', () => {
    expect(shown(ENTRIES, '', Order.Newest).map((e) => e.slug)).toEqual(['b', 'c', 'a']);
    expect(shown(ENTRIES, '', Order.Oldest).map((e) => e.slug)).toEqual(['a', 'c', 'b']);
    expect(shown(ENTRIES, '', Order.Title).map((e) => e.slug)).toEqual(['a', 'b', 'c']);
  });

  it('searches title and slug without case', () => {
    expect(shown(ENTRIES, 'GAMMA', Order.Newest).map((e) => e.slug)).toEqual(['c']);
    expect(shown(ENTRIES, 'b', Order.Title).map((e) => e.slug)).toEqual(['b']);
  });
});

describe('previewPath', () => {
  it('fills the route with the slug', () => {
    expect(previewPath('/blog/{slug}', 'hello')).toBe('/blog/hello');
  });

  it('is unknown without a route', () => {
    expect(previewPath(null, 'hello')).toBeNull();
  });
});

describe('fieldsFor', () => {
  const text = '---\ntitle: A\npubDate: 2024-01-01\nextra: yes\nmeta:\n  a: 1\n---\n';

  it('lists schema fields, then the keys the file has beyond them, and skips nested maps', () => {
    expect(fieldsFor(BLOG, text).map((f) => f.key)).toEqual(['title', 'pubDate', 'tags', 'extra']);
  });
});

describe('values', () => {
  const text = '---\ntitle: A\ntags: [x]\n---\n\nBody\n';

  it('reads and writes a field in place', () => {
    expect(valueOf(text, 'title')).toBe('A');
    expect(applyField(text, 'title', 'B')).toBe(text.replace('title: A', 'title: B'));
  });

  it('writes tags from a comma list', () => {
    expect(applyField(text, 'tags', ['x', 'y'])).toContain('tags: [x, y]');
  });
});

describe('draftControl', () => {
  it('uses draft when the schema or file has it', () => {
    const withDraft = { ...BLOG, fields: [...BLOG.fields, { key: 'draft', type: FieldType.Boolean, required: false }] };

    expect(draftControl(withDraft, '---\ntitle: A\n---\n')).toEqual({ key: 'draft', inverted: false, on: false });
    expect(draftControl(BLOG, '---\ntitle: A\ndraft: true\n---\n')).toEqual({ key: 'draft', inverted: false, on: true });
  });

  it('reads published as the inverse', () => {
    expect(draftControl(BLOG, '---\npublished: false\n---\n')).toEqual({ key: 'published', inverted: true, on: true });
  });

  it('is absent when nothing can say draft', () => {
    expect(draftControl(BLOG, '---\ntitle: A\n---\n')).toBeNull();
  });
});

describe('locales of a collection', () => {
  const wiki = { ...BLOG, locales: [{ code: 'en', dir: 'w/en' }, { code: 'it', dir: 'w/it' }] };
  const tagged = (slug: string, locale: string): Entry => ({ ...entry(slug, slug, '2024-01-01'), locale });
  const ALL = [tagged('a', 'en'), tagged('b', 'it'), tagged('c', 'it')];

  it('shows the entries of one locale', () => {
    expect(entriesIn(wiki, ALL, 'it').map((e) => e.slug)).toEqual(['b', 'c']);
  });

  it('shows every entry when the collection has no locales', () => {
    expect(entriesIn(BLOG, ENTRIES, null)).toEqual(ENTRIES);
  });

  it('counts the entries of the first locale, not of all of them', () => {
    expect(firstLocale(wiki)).toBe('en');
    expect(countOf({ ...wiki, entries: ALL })).toBe(1);
    expect(countOf({ ...BLOG, entries: ENTRIES })).toBe(3);
  });
});

describe('rows of a list field', () => {
  const ROWS: Row[] = [{ title: 'A', url: 'a.dev', year: 2024 }, { title: 'B', url: 'b.dev', year: 2021 }];

  it('types a field as rows when this entry holds a list of objects', () => {
    const text = '---\nsources:\n  - title: A\n    url: a.dev\n---\n';
    const field = fieldsFor({ ...BLOG, fields: [{ key: 'sources', type: FieldType.Tags, required: false }] }, text)[0];

    expect(field.type).toBe(FieldType.Rows);
  });

  it('edits one cell and keeps a number a number', () => {
    expect(setCell(ROWS, 1, 'year', '2022')[1]).toEqual({ title: 'B', url: 'b.dev', year: 2022 });
    expect(setCell(ROWS, 0, 'year', 'soon')[0].year).toBe('soon');
    expect(setCell(ROWS, 0, 'title', 'Z')[0].title).toBe('Z');
    expect(ROWS[0].title).toBe('A');
  });

  it('adds an empty row with the keys of the others, drops and moves rows', () => {
    expect(addRow(ROWS)[2]).toEqual({ title: '', url: '', year: '' });
    expect(addRow([])).toEqual([{ title: '', url: '' }]);
    expect(dropRow(ROWS, 0)).toEqual([ROWS[1]]);
    expect(moveRow(ROWS, 0, 1)).toEqual([ROWS[1], ROWS[0]]);
    expect(moveRow(ROWS, 0, -1)).toEqual(ROWS);
  });
});
