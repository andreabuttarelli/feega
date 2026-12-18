import { describe, expect, it } from 'vitest';
import { frontmatterOf, yamlOf } from './mini-yaml';

describe('frontmatter', () => {
  it('reads scalars, quotes and inline lists', () => {
    const { fields, body } = frontmatterOf('---\nname: planner\ndescription: "Plans: first"\ntools: [\'a\', "b"]\n---\nBody line.\n');

    expect(fields).toEqual({ name: 'planner', description: 'Plans: first', tools: ['a', 'b'] });
    expect(body).toBe('Body line.');
  });

  it('reads block lists and one level of nested maps', () => {
    const { fields } = frontmatterOf('---\ntriggers:\n  - deploy\n  - ship\ntools:\n  write: false\n  bash: true\n---\nx');

    expect(fields.triggers).toEqual(['deploy', 'ship']);
    expect(fields.tools).toEqual({ write: 'false', bash: 'true' });
  });

  it('returns the whole text as the body without a frontmatter', () => {
    expect(frontmatterOf('# Title\n\ntext')).toEqual({ fields: {}, body: '# Title\n\ntext' });
  });

  it('survives CRLF', () => {
    expect(frontmatterOf('---\r\nname: a\r\n---\r\nbody').fields.name).toBe('a');
  });
});

describe('yaml', () => {
  it('reads block scalars and lists of maps', () => {
    const doc = yamlOf('title: T\ninstructions: |\n  one\n  two\nitems:\n  - slug: a\n    name: A\n  - slug: b\n    name: B\n');

    expect(doc.instructions).toBe('one\ntwo');
    expect(doc.items).toEqual([{ slug: 'a', name: 'A' }, { slug: 'b', name: 'B' }]);
  });
});
