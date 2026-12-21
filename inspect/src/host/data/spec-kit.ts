export enum BlockSourceKind {
  Collection = 'collection',
  File = 'file',
  Flows = 'flows',
  Checks = 'checks',
  Analytics = 'analytics',
  Composio = 'composio',
  Http = 'http',
  Mcp = 'mcp',
  Fn = 'fn',
  Markdown = 'markdown'
}

export type Raw = Record<string, unknown>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string };

export const bad = (problem: string): { ok: false; problem: string } => ({ ok: false, problem });
export const good = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });
export const isRecord = (value: unknown): value is Raw => value !== null && typeof value === 'object' && !Array.isArray(value);
export const text = (raw: Raw, key: string) => (typeof raw[key] === 'string' && raw[key] ? (raw[key] as string) : undefined);
export const count = (raw: Raw, key: string) => (Number.isInteger(raw[key]) && (raw[key] as number) > 0 ? (raw[key] as number) : undefined);
export const strings = (value: unknown) => (Array.isArray(value) && value.every((c) => typeof c === 'string') ? (value as string[]) : undefined);
export const oneOf = <T extends string>(values: T[], raw: unknown): T | undefined => values.find((v) => v === raw);
export const list = (values: string[]) => values.join(', ');

const ABSOLUTE = /^([\\/]|[A-Za-z]:)/;

export const insideRepository = (path: string) => !ABSOLUTE.test(path) && !path.split(/[\\/]/).includes('..');
