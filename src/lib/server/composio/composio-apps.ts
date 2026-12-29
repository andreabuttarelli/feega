import { PolicyRefusal, ToolRefusal, type AppTool, type AppsPort } from '../mcp/ports';

const BASE = 'https://backend.composio.dev/api/v3.1';
const SEARCH_LIMIT = 10;

type Config = { apiKey: string; fetcher?: typeof fetch };

type RawTool = { slug: string; toolkit?: { slug?: string }; description?: string; input_parameters?: unknown };

const READS_HINT = 'readOnlyHint';
const WRITES_HINTS = ['createHint', 'updateHint', 'destructiveHint'];
const NOT_READ_ONLY = 'This tool is not marked as only reading. Prepare what it would do and ask in chat.';
const NOT_FOLLOWED = 'This app is not followed by this project.';

const onlyReads = (tags: string[] = []): boolean => tags.includes(READS_HINT) && !tags.some((tag) => WRITES_HINTS.includes(tag));

const toolOf = (raw: RawTool): AppTool => ({ slug: raw.slug, app: raw.toolkit?.slug ?? '', description: raw.description ?? '', input: raw.input_parameters ?? {} });

export function composioApps({ apiKey, fetcher = fetch }: Config): AppsPort {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetcher(`${BASE}${path}`, { ...init, headers: { 'x-api-key': apiKey, 'content-type': 'application/json' } });
    if (!response.ok) {
      throw new ToolRefusal(`Connected apps are unavailable right now (${response.status}).`);
    }

    return (await response.json()) as T;
  }

  async function appsOf(orgId: string): Promise<string[]> {
    const query = new URLSearchParams({ user_ids: orgId, statuses: 'ACTIVE' });
    const { items = [] } = await call<{ items?: { toolkit?: { slug?: string } }[] }>(`/connected_accounts?${query}`);

    return [...new Set(items.flatMap((item) => item.toolkit?.slug ?? []))];
  }

  async function run(orgId: string, tool: string, args: Record<string, unknown>): Promise<unknown> {
    const out = await call<{ successful: boolean; data?: unknown; error?: string }>(`/tools/execute/${encodeURIComponent(tool)}`, { method: 'POST', body: JSON.stringify({ user_id: orgId, arguments: args, version: 'latest' }) });
    if (!out.successful) {
      throw new ToolRefusal(out.error ?? 'The app refused the call.');
    }

    return out.data;
  }

  return {
    run,

    async read(orgId, tool, args, apps) {
      const found = await call<{ toolkit?: { slug?: string }; tags?: string[] }>(`/tools/${encodeURIComponent(tool)}`);
      if (!apps.includes(found.toolkit?.slug ?? '')) {
        throw new PolicyRefusal(NOT_FOLLOWED);
      }
      if (!onlyReads(found.tags)) {
        throw new PolicyRefusal(NOT_READ_ONLY);
      }

      return run(orgId, tool, args);
    },

    async search(orgId, query, only) {
      const connected = await appsOf(orgId);
      const apps = only ? connected.filter((app) => only.includes(app)) : connected;
      if (apps.length === 0) {
        return [];
      }
      const params = new URLSearchParams({ toolkit_slug: apps.join(','), query, limit: String(SEARCH_LIMIT) });
      const { items = [] } = await call<{ items?: RawTool[] }>(`/tools?${params}`);

      return items.map(toolOf);
    }
  };
}
