import { callAfter, propsOf, stringsOf } from './source-text';
import { FieldType, type Field, type Value } from './types';

type Rule = { when: RegExp; type: FieldType };

const LONG_KEYS = /^(description|summary|excerpt|abstract|bio|subtitle)$/i;
const IMAGE_KEYS = /(image|cover|thumbnail|hero|poster|avatar|banner|photo)$/i;
const OPTIONAL = /\.(optional|nullish|nullable|default)\(/;

const EXPRESSION_RULES: Rule[] = [
  { when: /^(z|s)\.(coerce\.)?date\(|^(s)\.(isodate|datetime|date)\(|^z\.string\(\)\.(datetime|date)\(/, type: FieldType.Date },
  { when: /^(z|s)\.(coerce\.)?boolean\(/, type: FieldType.Boolean },
  { when: /^(z|s)\.(coerce\.)?number\(/, type: FieldType.Number },
  { when: /^(z|s)\.enum\(/, type: FieldType.Enum },
  { when: /^(z|s)\.array\(/, type: FieldType.Tags },
  { when: /^(image|reference)\(|^s\.image\(/, type: FieldType.Image }
];

const COMPUTED = /^s\.(slug|path|metadata|excerpt|toc|raw|mdx|markdown|unique|file)\(/;

const LAYER_TYPES: Record<string, FieldType> = {
  string: FieldType.Text,
  date: FieldType.Date,
  boolean: FieldType.Boolean,
  number: FieldType.Number,
  enum: FieldType.Enum,
  list: FieldType.Tags,
  image: FieldType.Image,
  markdown: FieldType.LongText,
  mdx: FieldType.LongText
};

function fallbackOf(expression: string): Value | undefined {
  const call = callAfter(expression, /\.default\(/);
  if (!call) {
    return undefined;
  }
  const text = call.inner.trim();
  if (text === 'true' || text === 'false') {
    return text === 'true';
  }
  if (text === '[]') {
    return [];
  }
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    return Number(text);
  }

  return /^["'`]/.test(text) ? stringsOf(text)[0] : undefined;
}

function textType(key: string): FieldType {
  if (IMAGE_KEYS.test(key)) {
    return FieldType.Image;
  }

  return LONG_KEYS.test(key) ? FieldType.LongText : FieldType.Text;
}

export function fieldOf(key: string, expression: string): Field | null {
  const expr = expression.trim();
  if (COMPUTED.test(expr)) {
    return null;
  }
  const rule = EXPRESSION_RULES.find((one) => one.when.test(expr));
  const type = rule?.type ?? textType(key);
  const field: Field = { key, type, required: !OPTIONAL.test(expr) };
  const fallback = fallbackOf(expr);
  if (fallback !== undefined) {
    field.fallback = fallback;
  }
  if (type === FieldType.Enum) {
    field.options = stringsOf(callAfter(expr, /enum\(/)?.inner ?? '');
  }

  return field;
}

export function objectFields(schemaText: string): Field[] {
  const object = callAfter(schemaText, /(?:z|s)\.object\(\s*\{/);
  if (!object) {
    return [];
  }

  return propsOf(object.inner).flatMap(([key, expression]) => fieldOf(key, expression) ?? []);
}

function layerOf(key: string, expression: string): Field | null {
  const props = new Map(propsOf(expression.trim().replace(/^\{/, '').replace(/\}$/, '')));
  const type = LAYER_TYPES[stringsOf(props.get('type') ?? '')[0] ?? ''];
  if (!type) {
    return null;
  }
  const field: Field = { key, type, required: props.get('required')?.trim() === 'true' };
  if (type === FieldType.Enum) {
    field.options = stringsOf(props.get('options') ?? '');
  }

  return field;
}

export function layerFields(fieldsText: string): Field[] {
  return propsOf(fieldsText.trim().replace(/^\{/, '').replace(/\}$/, '')).flatMap(([key, expression]) => layerOf(key, expression) ?? []);
}
