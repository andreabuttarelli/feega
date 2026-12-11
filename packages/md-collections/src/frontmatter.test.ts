import { describe, expect, it } from 'vitest';
import { bodyOf, fieldsOf, removeField, setField, withBody } from './frontmatter';
import type { Row, Value } from './types';

const POST = `---
title: "Hello: world"
pubDate: 2024-05-01
draft: false
tags: [one, "two words"]
author:
  name: Ada
  url: https://x.dev
description: >
  A long
  folded line
categories:
  - a
  - b
# keep this comment
---

# Hello

Body text.
`;

describe('fieldsOf', () => {
  it('reads scalars, lists, block scalars and keeps nested maps opaque', () => {
    const fields = fieldsOf(POST);

    expect(fields.title).toBe('Hello: world');
    expect(fields.pubDate).toBe('2024-05-01');
    expect(fields.draft).toBe(false);
    expect(fields.tags).toEqual(['one', 'two words']);
    expect(fields.categories).toEqual(['a', 'b']);
    expect(fields.description).toBe('A long folded line');
    expect(fields.author).toEqual({ raw: 'name: Ada\nurl: https://x.dev' });
  });

  it('returns nothing without front matter', () => {
    expect(fieldsOf('# Just text\n')).toEqual({});
  });
});

describe('setField', () => {
  it('changes only the touched key and keeps order, comments and the body', () => {
    const next = setField(POST, 'title', 'New title');

    expect(next).toBe(POST.replace('title: "Hello: world"', 'title: "New title"'));
  });

  it('keeps the flow style of a list', () => {
    expect(setField(POST, 'tags', ['x', 'y z', 'a,b'])).toContain('tags: [x, y z, "a,b"]');
  });

  it('keeps the block style of a list', () => {
    const next = setField(POST, 'categories', ['c']);

    expect(next).toContain('categories:\n  - c\n# keep this comment');
  });

  it('writes a boolean without quotes', () => {
    expect(setField(POST, 'draft', true)).toContain('draft: true\n');
  });

  it('appends a missing key at the end of the front matter', () => {
    expect(setField(POST, 'order', 3)).toContain('# keep this comment\norder: 3\n---');
  });

  it('creates the front matter when the file has none', () => {
    expect(setField('Body\n', 'title', 'Hi')).toBe('---\ntitle: Hi\n---\n\nBody\n');
  });

  it('quotes strings that would read as something else', () => {
    expect(setField(POST, 'title', 'true')).toContain('title: "true"');
    expect(setField(POST, 'title', 'a # b')).toContain('title: "a # b"');
  });

  it('keeps single quotes when the file used them', () => {
    expect(setField("---\ntitle: 'A'\n---\n", 'title', "It's")).toBe(`---\ntitle: 'It''s'\n---\n`);
  });

  it('keeps windows line endings', () => {
    const next = setField('---\r\ntitle: A\r\n---\r\nBody\r\n', 'title', 'B');

    expect(next).toBe('---\r\ntitle: B\r\n---\r\nBody\r\n');
  });

  it('leaves an unchanged document byte for byte', () => {
    expect(setField(POST, 'pubDate', '2024-05-01')).toBe(POST);
  });
});

describe('removeField', () => {
  it('drops the key and its continuation lines', () => {
    const next = removeField(POST, 'author');

    expect(next).not.toContain('author');
    expect(next).not.toContain('Ada');
    expect(next).toContain('description: >');
  });
});

describe('body', () => {
  it('reads and replaces the body only', () => {
    expect(bodyOf(POST)).toBe('\n# Hello\n\nBody text.\n');
    expect(withBody(POST, '\nNew\n')).toBe(POST.replace('\n# Hello\n\nBody text.\n', '\nNew\n'));
  });

  it('treats the whole file as body without front matter', () => {
    expect(bodyOf('# Hi\n')).toBe('# Hi\n');
  });
});

describe('lists of objects', () => {
  const WITH_SOURCES = `---
title: "Alan"
sources:
  - title: "Alan L. Hart – Wikipedia"
    url: "https://en.wikipedia.org/wiki/Alan_L._Hart"
    year: 2024
  - title: "Hart, Alan L. (1890-1962)"
    url: "https://www.historylink.org/File/22895"
    year: 2021
faq:
  - question: "Who?"
    answer: "A doctor."
---

Body
`;

  it('reads each item as a row of its keys', () => {
    expect(fieldsOf(WITH_SOURCES).sources).toEqual([
      { title: 'Alan L. Hart – Wikipedia', url: 'https://en.wikipedia.org/wiki/Alan_L._Hart', year: 2024 },
      { title: 'Hart, Alan L. (1890-1962)', url: 'https://www.historylink.org/File/22895', year: 2021 }
    ]);
    expect(fieldsOf(WITH_SOURCES).faq).toEqual([{ question: 'Who?', answer: 'A doctor.' }]);
  });

  it('keeps a list that holds nested values as it is', () => {
    const nested = '---\nsteps:\n  - name: a\n    tags:\n      - x\n---\n';

    expect(fieldsOf(nested).steps).toMatchObject({ raw: expect.any(String) });
  });

  it('writes the same rows back without touching the file', () => {
    const rows = fieldsOf(WITH_SOURCES).sources as Exclude<Value, { raw: string }>;

    expect(setField(WITH_SOURCES, 'sources', rows)).toBe(WITH_SOURCES);
  });

  it('changes only the edited row', () => {
    const rows = fieldsOf(WITH_SOURCES).sources as Row[];
    const next = setField(WITH_SOURCES, 'sources', [rows[0], { ...rows[1], year: 2022 }]);

    expect(next).toBe(WITH_SOURCES.replace('year: 2021', 'year: 2022'));
  });

  it('adds a row in the style of the others and removes one', () => {
    const rows = fieldsOf(WITH_SOURCES).sources as Row[];
    const added = setField(WITH_SOURCES, 'sources', [...rows, { title: 'New', url: 'https://n.dev', year: 2026 }]);

    expect(added).toContain('    year: 2021\n  - title: "New"\n    url: "https://n.dev"\n    year: 2026\nfaq:');
    expect(setField(WITH_SOURCES, 'sources', [rows[1]])).toBe(WITH_SOURCES.replace(/  - title: "Alan L[^]*?year: 2024\n/, ''));
  });

  it('reorders rows keeping their lines', () => {
    const rows = fieldsOf(WITH_SOURCES).sources as Row[];
    const swapped = setField(WITH_SOURCES, 'sources', [rows[1], rows[0]]);

    expect(fieldsOf(swapped).sources).toEqual([rows[1], rows[0]]);
    expect(swapped.indexOf('Hart, Alan L.')).toBeLessThan(swapped.indexOf('Wikipedia'));
  });
});
