import { createHash } from 'node:crypto';
import type { Row } from './data-model';
import type { FnResult } from './fn-host';
import type { MdAction } from './markdown-files';
import type { AnyAction, FnAction } from './fn-spec';
import { callRemote, type Call } from './remote-call';
import type { RemotePorts, Secrets } from './remote-ports';
import type { Action } from './remote-spec';
import { BlockSourceKind, isRecord } from './spec-kit';

const ActionKind = BlockSourceKind;

export type Scope = { row?: Row; input: Record<string, string | number> };
export type Preview = { target: string; payload: unknown };
export type Outcome = { ok: true; message: string; data: unknown } | { ok: false; message: string };
export type ActionDeps = { ports: RemotePorts; secrets: Secrets; now: () => number; log: (line: string) => Promise<void>; actor?: string; fn?: (action: FnAction) => Promise<FnResult>; md?: (action: MdAction) => Promise<unknown> };

export const OWNER = 'owner';

const BINDING = /\{\{\s*(row|input)\.([\w.-]+)\s*\}\}/g;
const WHOLE = /^\{\{\s*(row|input)\.([\w.-]+)\s*\}\}$/;
const MASK = '***';
const CREDENTIAL_KEY = /(secret|token|password|passwd|authorization|api[-_]?key|private[-_]?key)/i;
const RESULT_LOG_CHARS = 500;
const DONE = 'Done';
const INPUT_HASH_CHARS = 16;

enum Encoding {
  Plain,
  Url
}

function valueFor(from: string, name: string, scope: Scope): string | number | boolean | null {
  if (from === 'row') {
    if (!scope.row || !(name in scope.row)) {
      throw new Error(`The row has no column "${name}"`);
    }

    return scope.row[name];
  }
  if (!(name in scope.input)) {
    throw new Error(`The form has no value for "${name}"`);
  }

  return scope.input[name];
}

function fill(value: unknown, scope: Scope, encoding: Encoding): unknown {
  if (typeof value === 'string') {
    const whole = WHOLE.exec(value);
    if (whole && encoding === Encoding.Plain) {
      return valueFor(whole[1], whole[2], scope);
    }

    return value.replace(BINDING, (_, from: string, name: string) => {
      const text = String(valueFor(from, name, scope) ?? '');

      return encoding === Encoding.Url ? encodeURIComponent(text) : text;
    });
  }
  if (Array.isArray(value)) {
    return value.map((item) => fill(item, scope, encoding));
  }

  return isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, fill(inner, scope, encoding)])) : value;
}

export function bindAction(action: AnyAction, scope: Scope): AnyAction {
  if (action.kind === ActionKind.Fn) {
    return { ...action, args: fill(action.args, scope, Encoding.Plain) as unknown[] };
  }
  if (action.kind === ActionKind.Markdown) {
    return action;
  }
  if (action.kind === ActionKind.Http) {
    return { ...action, url: fill(action.url, scope, Encoding.Url) as string, ...(action.body !== undefined && { body: fill(action.body, scope, Encoding.Plain) }) };
  }

  return { ...action, args: fill(action.args, scope, Encoding.Plain) as Record<string, unknown> };
}

export function previewOf(action: AnyAction): Preview {
  if (action.kind === ActionKind.Fn) {
    return { target: `${action.fn}() in ${action.file ?? 'the functions file'}`, payload: action.args };
  }
  if (action.kind === ActionKind.Markdown) {
    return { target: `${action.op}() in ${action.glob}`, payload: action.args };
  }
  if (action.kind === ActionKind.Composio) {
    return { target: `Composio tool ${action.tool}`, payload: action.args };
  }
  if (action.kind === ActionKind.Mcp) {
    return { target: `MCP ${action.server}.${action.tool}`, payload: action.args };
  }

  const sent = Object.values(action.secrets ?? {}).map(({ secret }) => secret);

  return { target: `${action.method} ${action.url}${sent.length ? `, sends ${sent.join(', ')}` : ''}`, payload: action.body ?? null };
}

function masked(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(masked);
  }
  if (!isRecord(value)) {
    return value;
  }

  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, CREDENTIAL_KEY.test(key) ? MASK : masked(inner)]));
}

const callOf = (action: Action): Call => (action.kind === ActionKind.Http ? action : action.kind === ActionKind.Mcp ? action : { kind: action.kind, tool: action.tool, args: action.args });

const short = (data: unknown): unknown => {
  const text = JSON.stringify(masked(data)) ?? '';

  return text.length > RESULT_LOG_CHARS ? `${text.slice(0, RESULT_LOG_CHARS)}...` : masked(data);
};

async function viaFn(action: FnAction, fn: ActionDeps['fn']): Promise<unknown> {
  const reply = await fn?.(action);
  if (!reply?.ok) {
    throw new Error(reply?.message ?? 'Functions are not available here');
  }

  return reply.value;
}

const viaMd = (action: MdAction, md: ActionDeps['md']): Promise<unknown> => (md ? md(action) : Promise.reject(new Error('Markdown files are not available here')));

export async function runAction(action: AnyAction, { ports, secrets, now, log, actor = OWNER, fn, md }: ActionDeps): Promise<Outcome> {
  const { target, payload } = previewOf(action);
  const entry = { at: new Date(now()).toISOString(), actor, target, input: createHash('sha256').update(JSON.stringify(payload) ?? '').digest('hex').slice(0, INPUT_HASH_CHARS), payload: masked(payload) };
  const writeLog = (extra: object) => log(secrets.scrub(JSON.stringify({ ...entry, ...extra })));
  const started = performance.now();
  const took = () => Math.round(performance.now() - started);
  try {
    const data = action.kind === ActionKind.Fn ? await viaFn(action, fn) : action.kind === ActionKind.Markdown ? await viaMd(action, md) : await callRemote(callOf(action), ports, secrets);
    await writeLog({ ok: true, ms: took(), result: short(data) });

    return { ok: true, message: DONE, data };
  } catch (error) {
    const message = (error as Error).message;
    await writeLog({ ok: false, ms: took(), error: message });

    return { ok: false, message };
  }
}
