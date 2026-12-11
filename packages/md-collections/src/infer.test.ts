import { describe, expect, it } from 'vitest';
import { inferFields } from './infer';
import { FieldType } from './types';

const doc = (head: string) => `---\n${head}\n---\n\nBody\n`;

describe('inferFields', () => {
  it('reads the field types from the values across files', () => {
    const fields = inferFields([
      doc('title: A\ndate: 2024-01-02\ndraft: true\ntags: [x, y]\ncover: /a.png\norder: 2'),
      doc('title: B\ndate: 2024-02-02\nsummary: short')
    ]);

    expect(fields.map((f) => [f.key, f.type, f.required])).toEqual([
      ['title', FieldType.Text, true],
      ['date', FieldType.Date, true],
      ['draft', FieldType.Boolean, false],
      ['tags', FieldType.Tags, false],
      ['cover', FieldType.Image, false],
      ['order', FieldType.Number, false],
      ['summary', FieldType.LongText, false]
    ]);
  });

  it('leaves nested maps out', () => {
    expect(inferFields([doc('title: A\nauthor:\n  name: Ada')]).map((f) => f.key)).toEqual(['title']);
  });
});

describe('inferFields for lists of objects', () => {
  it('types a list of objects as rows, not tags', () => {
    const found = inferFields(['---\nsources:\n  - title: a\n    url: b\n---\n']);

    expect(found).toEqual([{ key: 'sources', type: FieldType.Rows, required: true }]);
  });
});
