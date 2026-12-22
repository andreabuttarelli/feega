import { select } from './json-select';
import { BlockSourceKind, bad, good, isRecord, list, oneOf, text, type Parsed, type Raw } from './spec-kit';

export const ActionKind = BlockSourceKind;

export enum HttpMethod {
  Get = 'GET',
  Post = 'POST',
  Put = 'PUT',
  Patch = 'PATCH',
  Delete = 'DELETE'
}

export type SecretHeaders = Record<string, { secret: string; prefix?: string }>;
type Reach = { rows?: string; refresh?: number };

export type Remote =
  | ({ kind: BlockSourceKind.Composio; tool: string; args?: Raw } & Reach)
  | ({ kind: BlockSourceKind.Http; url: string; secrets?: SecretHeaders } & Reach)
  | ({ kind: BlockSourceKind.Mcp; server: string; tool: string; args?: Raw } & Reach);

export type Action =
  | { kind: BlockSourceKind.Composio; tool: string; args: Raw; safe?: 'read' }
  | { kind: BlockSourceKind.Http; url: string; method: HttpMethod; body?: unknown; secrets?: SecretHeaders; safe?: 'read' }
  | { kind: BlockSourceKind.Mcp; server: string; tool: string; args: Raw; safe?: 'read' };

export type BindScope = { row: boolean; input: string[] };

export const REFRESH_MIN_SECONDS = 10;
export const REFRESH_MAX_SECONDS = 86_400;

const SECRET_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SECRET_PARAM = /^(api[-_]?key|key|token|access[-_]?token|secret|password|auth|authorization)$/i;
const LOCAL_HOST = /^(localhost|.*\.local|.*\.internal|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*|0\.0\.0\.0|\[.*\])$/i;
const BINDING = /\{\{\s*([^{}]*?)\s*\}\}/g;
const BOUND = /^(row|input)\.([\w.-]+)$/;
type RemoteKind = BlockSourceKind.Composio | BlockSourceKind.Http | BlockSourceKind.Mcp;
const REMOTE_KINDS: RemoteKind[] = [BlockSourceKind.Composio, BlockSourceKind.Http, BlockSourceKind.Mcp];
const METHODS = Object.values(HttpMethod);

const LITERAL_AUTH = /^(headers|apikey|api_key|token|password|authorization|secret)$/i;

const literalAuth = (raw: Raw, at: string): string | null => {
  const key = Object.keys(raw).find((name) => LITERAL_AUTH.test(name));

  return key ? `${at}.${key} is not allowed. Credentials live in team secrets: use secrets, as { "header": { "secret": "NAME" } }` : null;
};

export function parseHttpUrl(raw: unknown, at: string): Parsed<string> {
  const address = typeof raw === 'string' ? raw.replace(BINDING, 'x') : '';
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return bad(`${at} must be an https address`);
  }
  if (url.protocol !== 'https:') {
    return bad(`${at} must be an https address`);
  }
  if (LOCAL_HOST.test(url.hostname)) {
    return bad(`${at} points at a local or private address, which Feega does not call`);
  }
  if (url.username || url.password || [...url.searchParams.keys()].some((key) => SECRET_PARAM.test(key))) {
    return bad(`${at} holds a secret. Put it in secrets, as the name of a team secret`);
  }

  return good(raw as string);
}

export function parseSecrets(raw: unknown, at: string): Parsed<SecretHeaders | undefined> {
  if (raw === undefined) {
    return good(undefined);
  }
  if (!isRecord(raw)) {
    return bad(`${at} must map a header name to { "secret": "NAME" }`);
  }
  const headers: SecretHeaders = {};
  for (const [header, entry] of Object.entries(raw)) {
    if (!isRecord(entry) || typeof entry.secret !== 'string') {
      return bad(`${at}.${header} must be { "secret": "NAME" }, the name of a team secret, never its value`);
    }
    if (!SECRET_NAME.test(entry.secret)) {
      return bad(`${at}.${header}.secret must be the name of a secret, such as STRIPE_KEY`);
    }
    headers[header] = { secret: entry.secret, ...(typeof entry.prefix === 'string' && { prefix: entry.prefix }) };
  }

  return good(headers);
}

function parseArgs(raw: unknown, at: string): Parsed<Raw | undefined> {
  if (raw === undefined) {
    return good(undefined);
  }

  return isRecord(raw) ? good(raw) : bad(`${at}.args must be an object`);
}

function parseReach(raw: Raw, at: string): Parsed<Reach> {
  const rows = raw.rows;
  if (rows !== undefined) {
    try {
      select({}, String(rows).replace(/\[\*\]|\[\d+\]/g, '.x'));
    } catch (error) {
      if (/Unsupported/.test((error as Error).message)) {
        return bad(`${at}.rows is not a path Feega understands. Use keys, [0] and [*], for example $.data[*]`);
      }
    }
  }
  const refresh = raw.refresh;
  if (refresh !== undefined && !(Number.isInteger(refresh) && (refresh as number) >= REFRESH_MIN_SECONDS && (refresh as number) <= REFRESH_MAX_SECONDS)) {
    return bad(`${at}.refresh must be a number of seconds from ${REFRESH_MIN_SECONDS} to ${REFRESH_MAX_SECONDS}`);
  }

  return good({ ...(typeof rows === 'string' && { rows }), ...(refresh !== undefined && { refresh: refresh as number }) });
}

const needed = (raw: Raw, key: string, at: string, what: string): Parsed<string> => {
  const value = text(raw, key);

  return value ? good(value) : bad(`${at}.${key} must be ${what}`);
};

export function parseRemote(raw: Raw, at: string): Parsed<Remote> {
  const kind = oneOf(REMOTE_KINDS, raw.kind);
  const literal = literalAuth(raw, at);
  if (literal) {
    return bad(literal);
  }
  const reach = parseReach(raw, at);
  if (!kind || !reach.ok) {
    return reach.ok ? bad(`${at}.kind must be one of ${list(REMOTE_KINDS)}`) : reach;
  }
  const args = parseArgs(raw.args, at);
  if (!args.ok) {
    return args;
  }
  const withArgs = args.value ? { args: args.value } : {};
  if (kind === BlockSourceKind.Http) {
    const url = parseHttpUrl(raw.url, `${at}.url`);
    const secrets = parseSecrets(raw.secrets, `${at}.secrets`);
    if (!url.ok || !secrets.ok) {
      return url.ok ? (secrets as Parsed<never>) : url;
    }

    return good({ kind, url: url.value, ...(secrets.value && { secrets: secrets.value }), ...reach.value });
  }
  const tool = needed(raw, 'tool', at, kind === BlockSourceKind.Composio ? 'the slug of a Composio tool, such as STRIPE_LIST_SUBSCRIPTIONS' : 'the name of a tool of that MCP server');
  if (!tool.ok) {
    return tool;
  }
  if (kind === BlockSourceKind.Composio) {
    return good({ kind, tool: tool.value, ...withArgs, ...reach.value });
  }
  const server = needed(raw, 'server', at, 'the name of an MCP server the agent has');

  return server.ok ? good({ kind, server: server.value, tool: tool.value, ...withArgs, ...reach.value }) : server;
}

export function bindingsOf(value: unknown): string[] {
  if (typeof value === 'string') {
    return [...value.matchAll(BINDING)].map((match) => match[1]);
  }
  if (Array.isArray(value)) {
    return value.flatMap(bindingsOf);
  }

  return isRecord(value) ? Object.values(value).flatMap(bindingsOf) : [];
}

export function checkBindings(action: Raw, at: string, scope: BindScope): string | null {
  for (const inner of bindingsOf(action)) {
    const match = BOUND.exec(inner);
    if (!match) {
      return `${at} uses {{${inner}}}, but only {{row.name}} and {{input.name}} are filled in`;
    }
    const [, from, name] = match;
    if (from === 'row' && !scope.row) {
      return `${at} uses {{row.${name}}}, but this block has no row`;
    }
    if (from === 'input' && scope.input.length === 0) {
      return `${at} uses {{input.${name}}}, but this block has no form`;
    }
    if (from === 'input' && !scope.input.includes(name)) {
      return `${at} uses {{input.${name}}}, but the form has no field named "${name}"`;
    }
  }

  return null;
}

export function parseAction(raw: unknown, at: string, scope: BindScope): Parsed<Action> {
  if (!isRecord(raw)) {
    return bad(`${at} must be an object`);
  }
  const kind = oneOf(REMOTE_KINDS, raw.kind);
  if (!kind) {
    return bad(`${at}.kind must be one of ${list(REMOTE_KINDS)}`);
  }
  const literal = literalAuth(raw, at);
  if (literal) {
    return bad(literal);
  }
  const unbound = checkBindings(raw, at, scope);
  if (unbound) {
    return bad(unbound);
  }
  if (raw.safe !== undefined && raw.safe !== 'read') {
    return bad(`${at}.safe can only be read`);
  }
  const safe = raw.safe === 'read' ? ({ safe: 'read' } as const) : {};
  const args = parseArgs(raw.args, at);
  if (!args.ok) {
    return args;
  }
  if (kind === ActionKind.Http) {
    const url = parseHttpUrl(raw.url, `${at}.url`);
    const secrets = parseSecrets(raw.secrets, `${at}.secrets`);
    const method = raw.method === undefined ? HttpMethod.Post : oneOf(METHODS, raw.method);
    if (!url.ok || !secrets.ok) {
      return url.ok ? (secrets as Parsed<never>) : url;
    }
    if (!method) {
      return bad(`${at}.method must be one of ${list(METHODS)}`);
    }
    if (safe.safe && method !== HttpMethod.Get) {
      return bad(`${at}.safe is read only for a GET request`);
    }

    return good({ kind, url: url.value, method, ...(raw.body !== undefined && { body: raw.body }), ...(secrets.value && { secrets: secrets.value }), ...safe });
  }
  const tool = needed(raw, 'tool', at, 'the name of the tool to call');
  if (!tool.ok) {
    return tool;
  }
  if (kind === ActionKind.Composio) {
    return good({ kind, tool: tool.value, args: args.value ?? {}, ...safe });
  }
  const server = needed(raw, 'server', at, 'the name of an MCP server the agent has');

  return server.ok ? good({ kind, server: server.value, tool: tool.value, args: args.value ?? {}, ...safe }) : server;
}
