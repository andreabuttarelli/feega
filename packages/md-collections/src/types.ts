export enum FieldType {
  Text = 'text',
  LongText = 'longtext',
  Date = 'date',
  Boolean = 'boolean',
  Number = 'number',
  Enum = 'enum',
  Tags = 'tags',
  Image = 'image'
}

export enum Tool {
  Astro = 'astro',
  Contentlayer = 'contentlayer',
  Velite = 'velite',
  Nuxt = 'nuxt',
  Plain = 'plain'
}

export type Field = {
  key: string;
  type: FieldType;
  required: boolean;
  options?: string[];
  fallback?: Value;
};

export type Opaque = { raw: string };

export type Value = string | number | boolean | null | string[] | Opaque;

export type Locale = { code: string; dir: string };

export type Collection = {
  id: string;
  name: string;
  tool: Tool;
  dir: string;
  fields: Field[];
  route: string | null;
  schema: boolean;
  locales: Locale[];
};

export type Entry = {
  path: string;
  slug: string;
  title: string;
  date: string;
  draft: boolean | null;
  locale: string | null;
};

export type ProjectFiles = {
  paths: string[];
  read: (path: string) => Promise<string>;
};

export const isOpaque = (value: Value | undefined): value is Opaque => typeof value === 'object' && value !== null && !Array.isArray(value);

export type CollectionView = Collection & { entries: Entry[] };

export enum EntryOp {
  Read = 'read',
  Write = 'write',
  Create = 'create',
  Remove = 'remove',
  Upload = 'upload',
  Image = 'image'
}

export const WRITING_OPS: ReadonlySet<EntryOp> = new Set([EntryOp.Write, EntryOp.Create, EntryOp.Remove]);

export type EntryAsk =
  | { op: EntryOp.Read; path: string }
  | { op: EntryOp.Write; path: string; text: string }
  | { op: EntryOp.Create; collection: string; title: string; locale?: string }
  | { op: EntryOp.Remove; path: string }
  | { op: EntryOp.Upload; name: string; data: string }
  | { op: EntryOp.Image; src: string };

export type EntryReply = { ok: true; text?: string; path?: string; url?: string } | { ok: false; reason: string };
