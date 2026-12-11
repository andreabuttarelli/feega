import { describe, expect, it } from 'vitest';
import { entriesOf, newEntry, slugify, summaryOf } from './entries';
import { FieldType, Tool, type Collection } from './types';

const BLOG: Collection = {
  id: 'src/content/blog',
  name: 'blog',
  tool: Tool.Astro,
  dir: 'src/content/blog',
  schema: true,
  locales: [],
  route: '/blog/{slug}',
  fields: [
    { key: 'title', type: FieldType.Text, required: true },
    { key: 'pubDate', type: FieldType.Date, required: true },
    { key: 'draft', type: FieldType.Boolean, required: false, fallback: false },
    { key: 'category', type: FieldType.Enum, required: true, options: ['news', 'tutorial'] },
    { key: 'tags', type: FieldType.Tags, required: false, fallback: [] },
    { key: 'description', type: FieldType.LongText, required: false }
  ]
};

describe('slugify', () => {
  it('lowercases, drops accents and joins with dashes', () => {
    expect(slugify('  Il mio Primo Post: è fatto! ')).toBe('il-mio-primo-post-e-fatto');
  });

  it('never returns an empty slug', () => {
    expect(slugify('???')).toBe('untitled');
  });
});

describe('summaryOf', () => {
  it('reads title, date, draft and slug', () => {
    const text = '---\ntitle: Hello\npubDate: 2024-05-01\ndraft: true\n---\n\nBody\n';

    expect(summaryOf('src/content/blog/hello.md', text)).toEqual({ path: 'src/content/blog/hello.md', slug: 'hello', title: 'Hello', date: '2024-05-01', draft: true, locale: null });
  });

  it('falls back to the first heading, then the slug', () => {
    expect(summaryOf('blog/a.md', '# From heading\n').title).toBe('From heading');
    expect(summaryOf('blog/b.md', 'plain\n').title).toBe('b');
  });

  it('reads published false as a draft and no key as unknown', () => {
    expect(summaryOf('a.md', '---\npublished: false\n---\n').draft).toBe(true);
    expect(summaryOf('a.md', '---\ntitle: A\n---\n').draft).toBeNull();
  });

  it('names a folder entry after its folder', () => {
    expect(summaryOf('blog/my-post/index.mdx', '---\ntitle: T\n---\n').slug).toBe('my-post');
  });
});

describe('newEntry', () => {
  it('creates the file in the collection folder with schema defaults', () => {
    const made = newEntry(BLOG, 'My first post', [], '2026-12-09');

    expect(made.path).toBe('src/content/blog/my-first-post.md');
    expect(made.text).toBe('---\ntitle: My first post\npubDate: 2026-12-09\ndraft: true\ncategory: news\ntags: []\n---\n\n');
  });

  it('keeps the extension and folder style the collection already uses', () => {
    const made = newEntry(BLOG, 'Next', ['src/content/blog/a/index.mdx', 'src/content/blog/b/index.mdx'], '2026-12-09');

    expect(made.path).toBe('src/content/blog/next/index.mdx');
  });

  it('never overwrites an existing slug', () => {
    const made = newEntry(BLOG, 'Hello', ['src/content/blog/hello.md', 'src/content/blog/hello-2.md'], '2026-12-09');

    expect(made.path).toBe('src/content/blog/hello-3.md');
  });

  it('has no draft key when the schema has no draft field', () => {
    const made = newEntry({ ...BLOG, fields: [BLOG.fields[0]] }, 'A', [], '2026-12-09');

    expect(made.text).toBe('---\ntitle: A\n---\n\n');
  });
});

describe('localized collections', () => {
  const view = { id: 'w/en/c', name: 'c', tool: Tool.Plain, dir: 'w/en/c', fields: [], route: null, schema: false, locales: [{ code: 'en', dir: 'w/en/c' }, { code: 'it', dir: 'w/it/c' }] };
  const paths = ['w/en/c/a.md', 'w/it/c/a.md', 'w/it/c/b.md'];
  const read = async () => '---\ntitle: T\n---\n';

  it('lists the entries of every locale tagged with its code', async () => {
    const entries = await entriesOf(view, paths, read);

    expect(entries.map((e) => [e.path, e.locale])).toEqual([['w/en/c/a.md', 'en'], ['w/it/c/a.md', 'it'], ['w/it/c/b.md', 'it']]);
  });

  it('creates the post in the folder of the asked locale', () => {
    expect(newEntry(view, 'Hi', paths, '2026-01-01', 'it').path).toBe('w/it/c/hi.md');
  });
});
