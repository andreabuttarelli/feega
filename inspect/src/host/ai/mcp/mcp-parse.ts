import { McpTransport, type ParsedMcp } from './mcp-types';

export enum JsonShape {
  McpServers = 'mcpServers',
  Servers = 'servers',
  ContextServers = 'context_servers',
  SettingsMcp = 'mcp.servers'
}

type Raw = Record<string, unknown>;

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value);

const textMap = (value: unknown): Record<string, string> => (isRaw(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)])) : {});

const textList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

const URL_KEYS = ['url', 'serverUrl', 'httpUrl'];

const TRANSPORTS: Record<string, McpTransport> = { sse: McpTransport.Sse, http: McpTransport.Http, 'streamable-http': McpTransport.Http, streamable_http: McpTransport.Http, stdio: McpTransport.Stdio };

const withoutComments = (text: string): string => text.replace(/^\s*\/\/.*$/gm, '');

const entryOf = (name: string, raw: unknown): ParsedMcp | null => {
  if (!isRaw(raw)) {
    return null;
  }

  const nested = isRaw(raw.command) ? raw.command : null;
  const url = String(URL_KEYS.map((key) => raw[key]).find((value) => typeof value === 'string') ?? '');
  const command = String(nested ? (nested.path ?? '') : (raw.command ?? ''));
  if (!url && !command) {
    return null;
  }

  const declared = typeof raw.type === 'string' ? TRANSPORTS[raw.type] : undefined;
  const transport = declared ?? (url ? McpTransport.Http : McpTransport.Stdio);

  return { name, transport, command: url ? '' : command, args: textList(nested ? nested.args : raw.args), env: textMap(nested ? nested.env : raw.env), url, headers: textMap(raw.headers) };
};

const tableOf = (root: unknown, shape: JsonShape): unknown => {
  if (!isRaw(root)) {
    return null;
  }
  if (shape === JsonShape.SettingsMcp) {
    return isRaw(root.mcp) ? root.mcp.servers : null;
  }

  return root[shape];
};

export const fromJson = (text: string, shape: JsonShape): ParsedMcp[] => {
  let root: unknown;
  try {
    root = JSON.parse(withoutComments(text));
  } catch {
    return [];
  }

  const table = tableOf(root, shape);
  if (!isRaw(table)) {
    return [];
  }

  return Object.entries(table).flatMap(([name, raw]) => {
    const entry = entryOf(name, raw);
    return entry ? [entry] : [];
  });
};

const unquote = (value: string): string => value.trim().replace(/^"(.*)"$/, '$1');

const tomlValue = (value: string): unknown => {
  const text = value.trim();
  if (text.startsWith('[')) {
    return [...text.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]);
  }
  if (text.startsWith('{')) {
    return Object.fromEntries([...text.matchAll(/([A-Za-z0-9_-]+|"[^"]*")\s*=\s*"((?:[^"\\]|\\.)*)"/g)].map((match) => [unquote(match[1]), match[2]]));
  }

  return unquote(text);
};

const HEADER = /^\[mcp_servers\.("[^"]+"|[^.\]]+)(?:\.([A-Za-z_]+))?\]$/;

export const fromToml = (text: string): ParsedMcp[] => {
  const servers = new Map<string, Raw>();
  let target: Raw | null = null;

  for (const line of text.split(/\r?\n/).map((row) => row.trim())) {
    if (line.startsWith('[')) {
      const found = HEADER.exec(line);
      target = null;
      if (found) {
        const name = unquote(found[1]);
        const server = servers.get(name) ?? {};
        servers.set(name, server);
        const sub = found[2];
        target = sub ? ((server[sub] = {}) as Raw) : server;
      }
      continue;
    }
    const at = line.indexOf('=');
    if (target && at > 0 && !line.startsWith('#')) {
      target[unquote(line.slice(0, at))] = tomlValue(line.slice(at + 1));
    }
  }

  return [...servers].flatMap(([name, raw]) => {
    const entry = entryOf(name, { ...raw, headers: raw.http_headers ?? raw.headers });
    return entry ? [entry] : [];
  });
};
