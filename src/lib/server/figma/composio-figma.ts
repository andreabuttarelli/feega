import { FigmaPortError, type FigmaPort } from './port';

const BASE = 'https://backend.composio.dev/api/v3.1';
const TOOLKIT = 'figma';
const EXTRACT_TOOL = 'FIGMA_EXTRACT_DESIGN_TOKENS';
const VARIABLES_TOOL = 'FIGMA_GET_LOCAL_VARIABLES';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_CONNECTED = 409;
const HTTP_BAD_GATEWAY = 502;

const FORBIDDEN_TEXT = /403|forbidden|scope|enterprise/i;
const NOT_FOUND_TEXT = /404|not found/i;
const HTTP_NOT_FOUND = 404;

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
    const status = FORBIDDEN_TEXT.test(text) ? HTTP_FORBIDDEN : NOT_FOUND_TEXT.test(text) ? HTTP_NOT_FOUND : HTTP_BAD_REQUEST;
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
    extractStyles: (orgId, fileKey) => run(orgId, EXTRACT_TOOL, { file_key: fileKey, include_variables: false, include_local_styles: true, extract_from_nodes: true }),
    localVariables: (orgId, fileKey) => run(orgId, VARIABLES_TOOL, { file_key: fileKey })
  };
}
