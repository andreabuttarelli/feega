export enum PropKind {
  Select = 'select',
  Toggle = 'toggle',
  Text = 'text',
  Number = 'number',
  Children = 'children',
  Array = 'array',
  Object = 'object',
  Callback = 'callback',
  Color = 'color',
  Date = 'date',
  Image = 'image',
  Link = 'link',
  Font = 'font'
}

export type Scalar = string | number | boolean;

export type PropValue = Scalar | null | PropValue[] | { [key: string]: PropValue };

export type Extras = { multiline?: boolean; min?: number; max?: number; step?: number; unit?: string; label?: string; hidden?: boolean };

export type PropControl = { name: string; kind: PropKind; required: boolean; options?: Scalar[]; default?: PropValue; item?: PropControl; fields?: PropControl[] } & Extras;

export enum TypeTag {
  String = 'string',
  Number = 'number',
  Boolean = 'boolean',
  Literal = 'literal',
  Union = 'union',
  Node = 'node',
  Nullish = 'nullish',
  Unknown = 'unknown',
  Function = 'function',
  Array = 'array',
  Object = 'object',
  Date = 'date'
}

export type PropType = { tag: TypeTag; members?: PropType[]; literal?: Scalar; element?: PropType; fields?: PropMember[] };

export type PropMember = { name: string; optional: boolean; type: PropType | null; fallback?: PropValue };

type Typed = { kind: PropKind; options?: Scalar[]; item?: PropControl; fields?: PropControl[] } & Extras;

const CHILDREN = 'children';
const COLOR_VALUE = /^(#[0-9a-f]{3,8}|(rgb|hsl|oklch|lab)a?\(.*\))$/i;
const FUNCTION_MARK = { $fn: true };

export const NOOP: PropValue = FUNCTION_MARK;
export const SAMPLE_TEXT: PropValue = { $text: 'Text' };

const LINK_NAME = /url|src|href|image|img|avatar|photo|picture|thumb/i;
const SAMPLE_STRING = 'Sample text';
export const SAMPLE_LINK = 'https://example.com';

export const sampleStringOf = (name: string): string => (LINK_NAME.test(name) ? SAMPLE_LINK : SAMPLE_STRING);
export const isNoop = (value: unknown): boolean => typeof value === 'object' && value !== null && (value as { $fn?: unknown }).$fn === true;

const TAG_OF_FALLBACK: Record<string, (value: PropValue) => TypeTag> = {
  string: () => TypeTag.String,
  number: () => TypeTag.Number,
  boolean: () => TypeTag.Boolean,
  object: (value) => (Array.isArray(value) ? TypeTag.Array : isNoop(value) ? TypeTag.Function : TypeTag.Object)
};

export const tagOfFallback = (fallback: PropValue | undefined): TypeTag => (fallback === undefined || fallback === null ? TypeTag.String : TAG_OF_FALLBACK[typeof fallback](fallback));

const PRIORITY: TypeTag[] = [TypeTag.Node, TypeTag.Array, TypeTag.Object, TypeTag.Date, TypeTag.String, TypeTag.Number, TypeTag.Boolean, TypeTag.Function];

function selectOf(members: PropType[]): Typed | null {
  const options = members.map((member) => (member.tag === TypeTag.Literal ? member.literal : undefined));
  return options.length > 0 && options.every((option) => option !== undefined) ? { kind: PropKind.Select, options: options as Scalar[] } : null;
}

function unionKind(type: PropType): Typed | null {
  const members = (type.members ?? []).filter((member) => member.tag !== TypeTag.Nullish);
  const winner = PRIORITY.map((tag) => members.find((member) => member.tag === tag)).find(Boolean);
  return selectOf(members) ?? (winner ? typedOf(winner) : null);
}

const kind = (value: PropKind) => (): Typed => ({ kind: value });

const ITEM_NAME = 'item';

function arrayKind(type: PropType): Typed {
  const item = type.element ? controlOf({ name: ITEM_NAME, optional: false, type: type.element, fallback: undefined }) : null;

  return { kind: PropKind.Array, ...(item && { item }) };
}

function objectKind(type: PropType): Typed {
  const fields = (type.fields ?? []).flatMap((member) => controlOf(member) ?? []);

  return { kind: PropKind.Object, ...(fields.length > 0 && { fields }) };
}
const none = (): null => null;

const KIND_OF: Record<TypeTag, (type: PropType) => Typed | null> = {
  [TypeTag.String]: kind(PropKind.Text),
  [TypeTag.Number]: kind(PropKind.Number),
  [TypeTag.Boolean]: kind(PropKind.Toggle),
  [TypeTag.Node]: kind(PropKind.Children),
  [TypeTag.Function]: kind(PropKind.Callback),
  [TypeTag.Array]: arrayKind,
  [TypeTag.Object]: objectKind,
  [TypeTag.Date]: kind(PropKind.Date),
  [TypeTag.Union]: unionKind,
  [TypeTag.Literal]: none,
  [TypeTag.Nullish]: none,
  [TypeTag.Unknown]: none
};

export const typedOf = (type: PropType): Typed | null => KIND_OF[type.tag](type);

type Rule = { when: RegExp; byValue?: RegExp; result: Typed };

const pixels = { kind: PropKind.Number, unit: 'px' } as const;

const STRING_RULES: Rule[] = [
  { when: /(colou?r|tint)$|^(bg|fill|stroke|background|tint)$/i, byValue: COLOR_VALUE, result: { kind: PropKind.Color } },
  { when: /^(src|image|img|avatar|logo|poster|photo|picture|cover|banner|thumb(nail)?)(Url|URL|Src)?$|(Src|Image|Img|Avatar|Logo|Poster|Cover|Banner)(Url)?$/, result: { kind: PropKind.Image } },
  { when: /^(href|url|to|link)$|(Href|Url|Link)$/, result: { kind: PropKind.Link } },
  { when: /^font(family)?$|FontFamily$/i, result: { kind: PropKind.Font } },
  { when: /^(description|body|text|content|message|bio|summary|caption)$/i, result: { kind: PropKind.Text, multiline: true } }
];

const NUMBER_RULES: Rule[] = [
  { when: /^opacity$|Opacity$/, result: { kind: PropKind.Number, min: 0, max: 1, step: 0.01 } },
  { when: /^progress$|Progress$/, result: { kind: PropKind.Number, min: 0, max: 100, unit: '%' } },
  { when: /(duration|delay|timeout|interval)$/i, result: { kind: PropKind.Number, unit: 'ms' } },
  { when: /(width|height|size|radius|gap|padding|margin|offset|blur|spacing)$|^(top|left|right|bottom)$/i, result: pixels }
];

const RULES: Partial<Record<PropKind, Rule[]>> = { [PropKind.Text]: STRING_RULES, [PropKind.Number]: NUMBER_RULES };

const matches = (rule: Rule, name: string, fallback: PropValue | undefined) => rule.when.test(name) || (typeof fallback === 'string' && rule.byValue?.test(fallback) === true);

const refined = (typed: Typed, name: string, fallback: PropValue | undefined): Typed => RULES[typed.kind]?.find((rule) => matches(rule, name, fallback))?.result ?? typed;

export function controlOf({ name, optional, type, fallback }: PropMember): PropControl | null {
  const resolved: PropType = type ?? { tag: name === CHILDREN ? TypeTag.Node : tagOfFallback(fallback) };
  const found = name === CHILDREN ? { kind: PropKind.Children } : typedOf(resolved);
  if (!found) {
    return null;
  }
  const typed = refined(found, name, fallback);
  const shown = typed.kind === PropKind.Callback ? undefined : fallback;
  return { name, ...typed, required: !optional && fallback === undefined, ...(shown !== undefined && { default: shown }) };
}

export function constructorTag(name: string): TypeTag {
  return CONSTRUCTOR_TAGS[name] ?? TypeTag.Unknown;
}

const CONSTRUCTOR_TAGS: Record<string, TypeTag> = {
  String: TypeTag.String,
  Number: TypeTag.Number,
  Boolean: TypeTag.Boolean,
  Array: TypeTag.Array,
  Object: TypeTag.Object,
  Function: TypeTag.Function,
  Date: TypeTag.Date
};
