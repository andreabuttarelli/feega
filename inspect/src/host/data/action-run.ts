import type { Row } from './data-model';
import { callRemote, type Call } from './remote-call';
import type { RemotePorts, Secrets } from './remote-ports';
import { ActionKind, type Action } from './remote-spec';
import { isRecord } from './spec-kit';

export type Scope = { row?: Row; input: Record<string, string | number> };
export type Preview = { target: string; payload: unknown };
export type Outcome = { ok: true; message: string; data: unknown } | { ok: false; message: string };
export type ActionDeps = { ports: RemotePorts; secrets: Secrets; now: () => number; log: (line: string) => Promise<void> };

const BINDING = /\{\{\s*(row|input)\.([\w.-]+)\s*\}\}/g;
const WHOLE = /^\{\{\s*(row|input)\.([\w.-]+)\s*\}\}$/;
const MASK = '***';
const CREDENTIAL_KEY = /(secret|token|password|passwd|authorization|api[-_]?key|private[-_]?key)/i;
const RESULT_LOG_CHARS = 500;
const DONE = 'Done';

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

export function bindAction(action: Action, scope: Scope): Action {
  if (action.kind === ActionKind.Http) {
    return { ...action, url: fill(action.url, scope, Encoding.Url) as string, ...(action.body !== undefined && { body: fill(action.body, scope, Encoding.Plain) }) };
  }

  return { ...action, args: fill(action.args, scope, Encoding.Plain) as Record<string, unknown> };
}

export function previewOf(action: Action): Preview {
  if (action.kind === ActionKind.Composio) {
    return { target: `Composio tool ${action.tool}`, payload: action.args };
  }
  if (action.kind === ActionKind.Mcp) {
    return { target: `MCP ${action.server}.${action.tool}`, payload: action.args };
  }

  return { target: `${action.method} ${action.url}`, payload: action.body ?? null };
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

export async function runAction(action: Action, { ports, secrets, now, log }: ActionDeps): Promise<Outcome> {
  const { target, payload } = previewOf(action);
  const entry = { at: new Date(now()).toISOString(), target, payload: masked(payload) };
  const writeLog = (extra: object) => log(secrets.scrub(JSON.stringify({ ...entry, ...extra })));
  try {
    const data = await callRemote(callOf(action), ports, secrets);
    await writeLog({ ok: true, result: short(data) });

    return { ok: true, message: DONE, data };
  } catch (error) {
    const message = (error as Error).message;
    await writeLog({ ok: false, error: message });

    return { ok: false, message };
  }
}
