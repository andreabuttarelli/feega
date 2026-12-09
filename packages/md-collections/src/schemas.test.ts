import { describe, expect, it } from 'vitest';
import { layerFields, objectFields } from './schemas';
import { FieldType } from './types';

describe('objectFields (zod and velite)', () => {
  const SCHEMA = `({ image }) => z.object({
    title: z.string().max(80),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
    heroImage: image().optional(),
    draft: z.boolean().default(false),
    rating: z.number().default(3),
    category: z.enum(['news', "tutorial"]),
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
  })`;

  it('maps each zod type to a field type', () => {
    const fields = objectFields(SCHEMA);

    expect(fields.map((f) => [f.key, f.type])).toEqual([
      ['title', FieldType.Text],
      ['description', FieldType.LongText],
      ['pubDate', FieldType.Date],
      ['heroImage', FieldType.Image],
      ['draft', FieldType.Boolean],
      ['rating', FieldType.Number],
      ['category', FieldType.Enum],
      ['tags', FieldType.Tags],
      ['cover', FieldType.Image]
    ]);
  });

  it('reads required, defaults and enum options', () => {
    const byKey = Object.fromEntries(objectFields(SCHEMA).map((f) => [f.key, f]));

    expect(byKey.title.required).toBe(true);
    expect(byKey.description.required).toBe(false);
    expect(byKey.draft.fallback).toBe(false);
    expect(byKey.rating.fallback).toBe(3);
    expect(byKey.tags.fallback).toEqual([]);
    expect(byKey.category.options).toEqual(['news', 'tutorial']);
  });

  it('reads velite helpers and skips the computed ones', () => {
    const fields = objectFields(`s.object({ title: s.string().max(99), slug: s.slug('post'), date: s.isodate(), body: s.mdx(), metadata: s.metadata(), tags: s.array(s.string()) }).transform((d) => d)`);

    expect(fields.map((f) => [f.key, f.type])).toEqual([
      ['title', FieldType.Text],
      ['date', FieldType.Date],
      ['tags', FieldType.Tags]
    ]);
  });
});

describe('layerFields (contentlayer)', () => {
  it('maps contentlayer field types', () => {
    const fields = layerFields(`{
      title: { type: 'string', required: true },
      date: { type: 'date', required: true },
      draft: { type: 'boolean' },
      tags: { type: 'list', of: { type: 'string' } },
      kind: { type: 'enum', options: ['a', 'b'] },
      weird: { type: 'json' }
    }`);

    expect(fields.map((f) => [f.key, f.type, f.required])).toEqual([
      ['title', FieldType.Text, true],
      ['date', FieldType.Date, true],
      ['draft', FieldType.Boolean, false],
      ['tags', FieldType.Tags, false],
      ['kind', FieldType.Enum, false]
    ]);
    expect(fields[4].options).toEqual(['a', 'b']);
  });
});
