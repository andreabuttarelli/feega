import { FigmaPortError, type FigmaPort } from './port';

const BASE = 'https://backend.composio.dev/api/v3.1';
const TOOLKIT = 'figma';
const FILE_TOOL = 'FIGMA_GET_FILE_JSON';
const NODES_TOOL = 'FIGMA_GET_FILE_NODES';
const VARIABLES_TOOL = 'FIGMA_GET_LOCAL_VARIABLES';
const IMAGE_FILLS_TOOL = 'FIGMA_GET_IMAGE_FILLS';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_CONNECTED = 409;
const HTTP_BAD_GATEWAY = 502;

const HTTP_NOT_FOUND = 404;
const HTTP_RATE_LIMITED = 429;

const STATUS_OF_ERROR: [RegExp, number][] = [
  [/429|rate limit/i, HTTP_RATE_LIMITED],
  [/403|forbidden|scope|enterprise/i, HTTP_FORBIDDEN],
  [/404|not found/i, HTTP_NOT_FOUND]
];

export type ComposioConfig = { apiKey: string; authConfigId?: string; fetcher?: typeof fetch };

type Account = { id: string; alias?: string | null };

type Rgba = { r: number; g: number; b: number; a?: number };
type Paint = { type?: string; visible?: boolean; opacity?: number; color?: Rgba };
type StyleNode = { fills?: Paint[]; effects?: unknown[]; style?: { fontFamily?: string; fontSize?: number } };
type FileStyles = { styles?: Record<string, { name: string; styleType: string }> };
type StyleNodes = { nodes?: Record<string, { document?: StyleNode } | null> };

const OPAQUE = 1;

function fillOf(node: StyleNode): Rgba | null {
  const paint = node.fills?.find((p) => p.type === 'SOLID' && p.visible !== false && p.color);
  if (!paint?.color) {
    return null;
  }

  return { ...paint.color, a: (paint.color.a ?? OPAQUE) * (paint.opacity ?? OPAQUE) };
}

const STYLE_SECTIONS: Record<string, { section: string; row: (name: string, node: StyleNode) => Record<string, unknown> | null }> = {
  FILL: { section: 'colors', row: (name, node) => (fillOf(node) ? { name, value: fillOf(node) } : null) },
  TEXT: { section: 'typography', row: (name, node) => (node.style ? { name, font_family: node.style.fontFamily, font_size: node.style.fontSize } : null) },
  EFFECT: { section: 'shadows', row: (name, node) => (node.effects?.length ? { name, shadows: node.effects } : null) }
};

function sectionsOf(styles: NonNullable<FileStyles['styles']>, nodes: NonNullable<StyleNodes['nodes']>): Record<string, Record<string, unknown>[]> {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const [id, { name, styleType }] of Object.entries(styles)) {
    const rule = STYLE_SECTIONS[styleType];
    const node = nodes[id]?.document;
    const row = rule && node ? rule.row(name, node) : null;
    if (row) {
      (out[rule.section] ??= []).push(row);
    }
  }

  return out;
}

export function composioFigma({ apiKey, authConfigId, fetcher = fetch }: ComposioConfig): FigmaPort {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetcher(`${BASE}${path}`, {
      method,
      headers: { 'x-api-key': apiKey, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!res.ok) {
      throw new FigmaPortError(`Composio ${method} ${path} answered ${res.status}`, res.status >= HTTP_BAD_REQUEST && res.status < HTTP_BAD_GATEWAY ? res.status : HTTP_BAD_GATEWAY);
    }

    return (await res.json()) as T;
  }

  async function authConfig(): Promise<string> {
    if (authConfigId) {
      return authConfigId;
    }
    const found = await call<{ items?: { id: string }[] }>('GET', `/auth_configs?${new URLSearchParams({ toolkit_slug: TOOLKIT })}`);
    if (found.items?.[0]) {
      return found.items[0].id;
    }
    const made = await call<{ auth_config: { id: string } }>('POST', '/auth_configs', { toolkit: { slug: TOOLKIT }, auth_config: { type: 'use_composio_managed_auth', name: 'Figma' } });

    return made.auth_config.id;
  }

  async function activeAccount(orgId: string): Promise<Account | null> {
    const query = new URLSearchParams({ user_ids: orgId, toolkit_slugs: TOOLKIT, statuses: 'ACTIVE' });
    const { items = [] } = await call<{ items?: Account[] }>('GET', `/connected_accounts?${query}`);

    return items[0] ?? null;
  }

  async function run(orgId: string, tool: string, args: Record<string, unknown>): Promise<unknown> {
    const account = await activeAccount(orgId);
    if (!account) {
      throw new FigmaPortError('Figma is not connected for this team', HTTP_NOT_CONNECTED);
    }
    const out = await call<{ successful: boolean; data?: unknown; error?: string }>('POST', `/tools/execute/${tool}`, { user_id: orgId, connected_account_id: account.id, version: 'latest', arguments: args });
    if (out.successful) {
      return out.data;
    }
    const text = out.error ?? '';
    const status = STATUS_OF_ERROR.find(([pattern]) => pattern.test(text))?.[1] ?? HTTP_BAD_REQUEST;
    throw new FigmaPortError(text || 'Figma refused the request', status);
  }

  return {
    connection: async (orgId) => {
      const account = await activeAccount(orgId);

      return account && { connectedBy: account.alias ?? '' };
    },
    startConnect: async (orgId, connectedBy) => {
      const link = await call<{ redirect_url: string }>('POST', '/connected_accounts/link', { auth_config_id: await authConfig(), user_id: orgId, alias: connectedBy });

      return { redirectUrl: link.redirect_url };
    },
    disconnect: async (orgId) => {
      const account = await activeAccount(orgId);
      if (account) {
        await call('DELETE', `/connected_accounts/${account.id}`);
      }
    },
    extractStyles: async (orgId, fileKey) => {
      const { styles = {} } = (await run(orgId, FILE_TOOL, { file_key: fileKey, response_detail: 'full' })) as FileStyles;
      const ids = Object.keys(styles);
      if (!ids.length) {
        return {};
      }
      const { nodes = {} } = (await run(orgId, NODES_TOOL, { file_key: fileKey, ids: ids.join(','), response_detail: 'full' })) as StyleNodes;

      return sectionsOf(styles, nodes);
    },
    localVariables: (orgId, fileKey) => run(orgId, VARIABLES_TOOL, { file_key: fileKey }),
    file: (orgId, fileKey) => run(orgId, FILE_TOOL, { file_key: fileKey, response_detail: 'full', geometry: 'paths' }),
    imageUrls: (orgId, fileKey) => run(orgId, IMAGE_FILLS_TOOL, { file_key: fileKey })
  };
}
