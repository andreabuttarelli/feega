import { FigmaPortError, type FigmaPort } from './port';

const BASE = 'https://backend.composio.dev/api/v3.1';
const TOOLKIT = 'figma';
const FILE_TOOL = 'FIGMA_GET_FILE_JSON';
const NODES_TOOL = 'FIGMA_GET_FILE_NODES';
const VARIABLES_TOOL = 'FIGMA_GET_LOCAL_VARIABLES';
const IMAGE_FILLS_TOOL = 'FIGMA_GET_IMAGE_FILLS';
const PROJECT_FILES_TOOL = 'FIGMA_GET_PROJECT_FILES';
const FRAME_PICTURES_TOOL = 'FIGMA_RENDER_IMAGES_OF_FILE_NODES';
const PICTURE_SCALE = 1;

const OUTLINE_DEPTH = 2;
const RETRY_AFTER = /retry[-_ ]?after\D{0,12}(\d+)/i;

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
    const wait = RETRY_AFTER.exec(text)?.[1];
    throw new FigmaPortError(text || 'Figma refused the request', status, wait ? Number(wait) : undefined);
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
    outline: (orgId, fileKey) => run(orgId, FILE_TOOL, { file_key: fileKey, depth: OUTLINE_DEPTH, response_detail: 'full' }),
    nodes: (orgId, fileKey, ids) => run(orgId, NODES_TOOL, { file_key: fileKey, ids: ids.join(','), geometry: 'paths' }),
    localVariables: (orgId, fileKey) => run(orgId, VARIABLES_TOOL, { file_key: fileKey }),
    imageUrls: (orgId, fileKey) => run(orgId, IMAGE_FILLS_TOOL, { file_key: fileKey }),
    projectFiles: (orgId, projectId) => run(orgId, PROJECT_FILES_TOOL, { project_id: projectId }),
    framePictures: (orgId, fileKey, ids) => run(orgId, FRAME_PICTURES_TOOL, { file_key: fileKey, ids: ids.join(','), format: 'png', scale: PICTURE_SCALE })
  };
}
