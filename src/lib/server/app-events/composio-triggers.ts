import { TriggerError, TriggerFailure, type ActiveTrigger, type TriggerPort } from './trigger-port';

const BASE = 'https://backend.composio.dev/api/v3.1';
const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

type Config = { apiKey: string; fetcher?: typeof fetch };

type Page<T> = { items?: T[]; next_cursor?: string | null };

type RawAccount = { id: string; alias?: string | null; toolkit?: { slug?: string } };

type RawKind = { slug: string; name?: string; description?: string; config?: unknown; toolkit?: { slug?: string } };

type RawActive = { id: string; trigger_name: string; connected_account_id?: string };

export function composioTriggers({ apiKey, fetcher = fetch }: Config): TriggerPort {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetcher(`${BASE}${path}`, { ...init, headers: { 'x-api-key': apiKey, 'content-type': 'application/json' } });
    if (!response.ok) {
      throw new TriggerError(`Composio answered ${response.status}`, TriggerFailure.Unavailable);
    }

    return (await response.json()) as T;
  }

  async function pages<T>(path: string, params: URLSearchParams): Promise<T[]> {
    const all: T[] = [];
    let cursor: string | null | undefined;

    for (let page = 0; page < MAX_PAGES; page++) {
      const query = new URLSearchParams(params);
      query.set('limit', String(PAGE_LIMIT));
      cursor && query.set('cursor', cursor);
      const got = await call<Page<T>>(`${path}?${query}`);
      all.push(...(got.items ?? []));
      cursor = got.next_cursor;
      if (!cursor) {
        break;
      }
    }

    return all;
  }

  const accountsOf = async (orgId: string): Promise<RawAccount[]> => pages<RawAccount>('/connected_accounts', new URLSearchParams({ user_ids: orgId, statuses: 'ACTIVE' }));

  const capitalized = (slug: string): string => slug.charAt(0).toUpperCase() + slug.slice(1);

  return {
    appName: (slug) =>
      call<{ name?: string }>(`/toolkits/${encodeURIComponent(slug)}`).then(
        (toolkit) => toolkit.name ?? capitalized(slug),
        () => capitalized(slug)
      ),

    connected: async (orgId) => [...new Set((await accountsOf(orgId)).flatMap((account) => account.toolkit?.slug ?? []))],

    async connectors(orgId) {
      const found: Record<string, string[]> = {};
      for (const account of await accountsOf(orgId)) {
        const slug = account.toolkit?.slug;
        if (slug) {
          (found[slug] ??= []).push(account.alias ?? '');
        }
      }

      return found;
    },

    accounts: async (orgId) => (await accountsOf(orgId)).map((account) => account.id),

    async create(orgId, { toolkit, slug, config }) {
      const account = (await accountsOf(orgId)).find((one) => one.toolkit?.slug === toolkit);
      if (!account) {
        throw new TriggerError(`${toolkit} is not connected`, TriggerFailure.NotConnected);
      }
      const made = await call<{ trigger_id: string }>(`/trigger_instances/${encodeURIComponent(slug)}/upsert`, { method: 'POST', body: JSON.stringify({ user_id: orgId, connected_account_id: account.id, trigger_config: config }) });

      return { triggerId: made.trigger_id, connectedAccountId: account.id };
    },

    async remove(triggerId) {
      const response = await fetcher(`${BASE}/trigger_instances/manage/${encodeURIComponent(triggerId)}`, { method: 'DELETE', headers: { 'x-api-key': apiKey } });
      const gone = [404, 409, 410].includes(response.status);
      if (!response.ok && !gone) {
        throw new TriggerError(`Composio answered ${response.status}`, TriggerFailure.Unavailable);
      }
    },

    async active(connectedAccountIds) {
      if (connectedAccountIds.length === 0) {
        return [];
      }
      const rows = await pages<RawActive>('/trigger_instances/active', new URLSearchParams({ connected_account_ids: connectedAccountIds.join(',') }));

      return rows.map((row): ActiveTrigger => ({ triggerId: row.id, slug: row.trigger_name, connectedAccountId: row.connected_account_id ?? '' }));
    },

    async kinds(toolkits) {
      if (toolkits.length === 0) {
        return [];
      }
      const rows = await pages<RawKind>('/triggers_types', new URLSearchParams({ toolkit_slugs: toolkits.join(',') }));

      return rows.map((row) => ({ slug: row.slug, name: row.name ?? row.slug, description: row.description ?? '', config: row.config ?? {}, toolkit: row.toolkit?.slug ?? '' }));
    }
  };
}
