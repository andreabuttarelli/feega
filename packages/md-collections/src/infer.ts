import { fieldsOf } from './frontmatter';
import { FieldType, isOpaque, isRows, type Field, type Value } from './types';

const DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/;
const IMAGE_KEYS = /(image|cover|thumbnail|hero|poster|avatar|banner|photo)$/i;
const LONG_KEYS = /^(description|summary|excerpt|abstract|bio|subtitle)$/i;
const LONG_TEXT_CHARS = 120;

function typeOf(key: string, value: Value): FieldType | null {
  if (isOpaque(value) || value === null) {
    return null;
  }
  if (typeof value === 'boolean') {
    return FieldType.Boolean;
  }
  if (typeof value === 'number') {
    return FieldType.Number;
  }
  if (isRows(value)) {
    return FieldType.Rows;
  }
  if (Array.isArray(value)) {
    return FieldType.Tags;
  }
  if (DATE.test(value)) {
    return FieldType.Date;
  }
  if (IMAGE_KEYS.test(key)) {
    return FieldType.Image;
  }

  return LONG_KEYS.test(key) || value.length > LONG_TEXT_CHARS || value.includes('\n') ? FieldType.LongText : FieldType.Text;
}

export function inferFields(documents: string[]): Field[] {
  const seen = new Map<string, { type: FieldType; count: number }>();

  for (const text of documents) {
    for (const [key, value] of Object.entries(fieldsOf(text))) {
      const type = typeOf(key, value);
      const known = seen.get(key);
      if (type && !known) {
        seen.set(key, { type, count: 1 });
      }
      if (type && known) {
        known.count += 1;
      }
    }
  }

  return [...seen].map(([key, { type, count }]) => ({ key, type, required: count === documents.length }));
}
