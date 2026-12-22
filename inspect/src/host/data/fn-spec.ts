import type { MdAction } from './markdown-files';
import { checkBindings, parseAction, type Action, type BindScope } from './remote-spec';
import { BlockSourceKind, bad, good, insideRepository, isRecord, list, oneOf, strings, text, type Parsed, type Raw } from './spec-kit';

export enum FnOp {
  Create = 'create',
  Update = 'update',
  Remove = 'remove'
}

export enum ArgType {
  String = 'string',
  Number = 'number',
  Boolean = 'boolean',
  Object = 'object',
  Array = 'array',
  Any = 'any'
}

export type FnConfig = { file?: string; read: string[]; args: Record<string, ArgType[]> };
export type FnSource = { kind: BlockSourceKind.Fn; fn: string; params?: Raw };
export type FnAction = { kind: BlockSourceKind.Fn; fn: string; args: unknown[]; file?: string };
export type AnyAction = Action | FnAction | MdAction;
export type Writable = { key: string[]; columns: string[]; ops: FnOp[]; glob?: string };

const SLUG_KEY = ['slug'];

export const READ_FN = 'list';
export const OP_FN: Record<FnOp, string> = { [FnOp.Create]: 'create', [FnOp.Update]: 'update', [FnOp.Remove]: 'remove' };

const FN_NAME = /^[A-Za-z_][\w$]{0,63}$/;
const COLUMN = /^[\w][\w .-]{0,63}$/;
const FILE = /\.(ts|mts|js|mjs|cjs)$/;
const RESERVED = ['default', 'constructor', 'prototype', '__proto__'];
const OPS = Object.values(FnOp);
const ARG_TYPES = Object.values(ArgType);

const isJsonObject = (value: unknown) => isRecord(value);

const CHECKS: Record<ArgType, (value: unknown) => boolean> = {
  [ArgType.String]: (value) => typeof value === 'string',
  [ArgType.Number]: (value) => typeof value === 'number' && Number.isFinite(value),
  [ArgType.Boolean]: (value) => typeof value === 'boolean',
  [ArgType.Object]: isJsonObject,
  [ArgType.Array]: Array.isArray,
  [ArgType.Any]: () => true
};

const nameOk = (name: string) => FN_NAME.test(name) && !RESERVED.includes(name);

export const readsOf = (config: FnConfig | undefined): Set<string> => new Set([READ_FN, ...(config?.read ?? [])]);

export function argsProblem(config: FnConfig | undefined, fn: string, args: unknown[]): string | null {
  const shape = config?.args[fn];
  if (!shape) {
    return null;
  }
  if (args.length !== shape.length) {
    return `${fn} takes ${shape.length} input${shape.length === 1 ? '' : 's'}, it got ${args.length}`;
  }
  const wrong = shape.findIndex((type, index) => !CHECKS[type](args[index]));

  return wrong < 0 ? null : `Input ${wrong + 1} of ${fn} must be ${shape[wrong]}`;
}

export function parseFunctions(raw: unknown): Parsed<FnConfig | undefined> {
  if (raw === undefined) {
    return good(undefined);
  }
  if (!isRecord(raw)) {
    return bad('functions must be an object: { "read": ["search"], "args": { "update": ["object", "object"] } }');
  }
  const file = text(raw, 'file');
  if (file && (!insideRepository(file) || !FILE.test(file))) {
    return bad('functions.file must be a .ts, .js or .mjs file inside the repository');
  }
  const read = raw.read === undefined ? [] : strings(raw.read);
  if (!read || !read.every(nameOk)) {
    return bad('functions.read must list function names, for example ["search"]');
  }
  const args: Record<string, ArgType[]> = {};
  for (const [name, shape] of Object.entries(isRecord(raw.args) ? raw.args : {})) {
    const types = Array.isArray(shape) ? shape.map((type) => oneOf(ARG_TYPES, type)) : [];
    if (!nameOk(name) || !Array.isArray(shape) || types.some((type) => !type)) {
      return bad(`functions.args.${name} must list the type of each input, from ${list(ARG_TYPES)}`);
    }
    args[name] = types as ArgType[];
  }

  return good({ ...(file && { file }), read, args });
}

export function parseFnSource(raw: Raw, at: string): Parsed<FnSource> {
  const fn = text(raw, 'fn');
  if (!fn || !nameOk(fn)) {
    return bad(`${at}.source.fn must be the name of a function of the functions file, such as list`);
  }
  if (raw.params !== undefined && !isRecord(raw.params)) {
    return bad(`${at}.source.params must be an object`);
  }

  return good({ kind: BlockSourceKind.Fn, fn, ...(raw.params !== undefined && { params: raw.params as Raw }) });
}

export function parseFnAction(raw: Raw, at: string, scope: BindScope): Parsed<FnAction> {
  const fn = text(raw, 'fn');
  if (!fn || !nameOk(fn)) {
    return bad(`${at}.fn must be the name of a function of the functions file`);
  }
  if (raw.safe !== undefined) {
    return bad(`${at}.safe is not allowed on a function. Declare read functions in functions.read`);
  }
  if (raw.payload !== undefined && !isRecord(raw.payload)) {
    return bad(`${at}.payload must be an object`);
  }
  const unbound = checkBindings(raw, at, scope);
  const args = Array.isArray(raw.args) ? raw.args : raw.payload === undefined ? [] : [raw.payload];

  return unbound ? bad(unbound) : good({ kind: BlockSourceKind.Fn, fn, args });
}

export function parseAnyAction(raw: unknown, at: string, scope: BindScope): Parsed<AnyAction> {
  return isRecord(raw) && (raw.fn !== undefined || raw.kind === BlockSourceKind.Fn) ? parseFnAction(raw, at, scope) : parseAction(raw, at, scope);
}

export function parseWritable(raw: unknown, at: string, source: { kind: string; glob?: string }): Parsed<Writable | undefined> {
  if (raw === undefined) {
    return good(undefined);
  }
  const markdown = source.kind === BlockSourceKind.Markdown;
  if (source.kind !== BlockSourceKind.Fn && !markdown) {
    return bad(`${at}.writable needs a source that calls a function, such as { "fn": "list" }, or markdown files`);
  }
  const key = markdown ? SLUG_KEY : isRecord(raw) ? strings(raw.key) : undefined;
  const columns = isRecord(raw) ? strings(raw.columns) : undefined;
  if (!key?.length || !key.every((name) => COLUMN.test(name))) {
    return bad(`${at}.writable.key must name the key columns of a row, for example ["id"]`);
  }
  if (!columns?.length || !columns.every((name) => COLUMN.test(name))) {
    return bad(`${at}.writable.columns must list the columns that may be edited`);
  }
  if (columns.some((name) => key.includes(name))) {
    return bad(`${at}.writable.columns holds a key column. A key is never edited`);
  }
  const ops = (raw as Raw).ops === undefined ? [FnOp.Update] : Array.isArray((raw as Raw).ops) ? ((raw as Raw).ops as unknown[]).map((op) => oneOf(OPS, op)) : [];
  if (!ops.length || ops.some((op) => !op)) {
    return bad(`${at}.writable.ops must list ${list(OPS)}`);
  }

  return good({ key, columns, ops: [...new Set(ops as FnOp[])], ...(markdown && { glob: source.glob }) });
}
