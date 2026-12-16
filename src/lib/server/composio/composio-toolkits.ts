import { ToolkitsError, ToolkitsFailure, type Toolkit, type ToolkitFilter, type ToolkitsPort } from './toolkits-port';
import { Category } from './categories';

export { Category };

const BASE = 'https://backend.composio.dev/api/v3.1';
const CATALOG_LIMIT = 200;
const HTTP_BAD_GATEWAY = 502;
const ERROR_SNIP = 300;
const EMPTY_KEY = 'COMPOSIO_API_KEY is empty';

type Config = { apiKey: string; fetcher?: typeof fetch };

type RawCategory = { id?: string; slug?: string; name?: string };

type RawToolkit = { slug: string; name?: string; meta?: { description?: string; logo?: string; categories?: RawCategory[] } };

type Account = { id: string; toolkit?: { slug?: string } };

const RECOMMENDED = ['notion', 'slack', 'linear', 'googleanalytics', 'posthog', 'figma', 'github'];

const BUCKET_KEYWORDS: [Category, RegExp][] = [
  [Category.Analytics, /analytic|data & |business intelligence|monitor/i],
  [Category.Communication, /chat|communicat|email|messag|video|phone|sms|social/i],
  [Category.Design, /design|media|image|video|photo|creative|audio/i],
  [Category.Productivity, /productiv|project|task|document|note|calendar|storage|crm|developer|collab/i]
];

function bucketOf(raw: RawToolkit): Category {
  const names = (raw.meta?.categories ?? []).map((c) => `${c.id ?? ''} ${c.slug ?? ''} ${c.name ?? ''}`).join(' ');

  return BUCKET_KEYWORDS.find(([, pattern]) => pattern.test(names))?.[0] ?? Category.More;
}

const rankOf = (slug: string) => {
  const at = RECOMMENDED.indexOf(slug);

  return at === -1 ? RECOMMENDED.length : at;
};

function messageOf(text: string): string {
  try {
    const body = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    if (typeof body.error === 'string') {
      return body.error;
    }
    if (body.error && typeof body.error.message === 'string') {
      return body.error.message;
    }
    if (typeof body.message === 'string') {
      return body.message;
    }
  } catch {
    return '';
  }

  return '';
}

async function detailOf(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');

  return (messageOf(text) || text).slice(0, ERROR_SNIP);
}

export function composioToolkits({ apiKey, fetcher = fetch }: Config): ToolkitsPort {
  const key = apiKey.trim();
  if (!key) {
    console.error(`composio: ${EMPTY_KEY}`);
  }

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!key) {
      throw new ToolkitsError(EMPTY_KEY, HTTP_BAD_GATEWAY, ToolkitsFailure.NotConfigured);
    }
    const headers: Record<string, string> = { 'x-api-key': key };
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    const res = await fetcher(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!res.ok) {
      const detail = await detailOf(res);
      console.error(`composio ${method} ${path} ${res.status}: ${detail}`);
      throw new ToolkitsError(`Composio ${method} ${path} answered ${res.status}: ${detail}`, HTTP_BAD_GATEWAY);
    }

    return (await res.json()) as T;
  }

  async function accountsOf(orgId: string, toolkit?: string): Promise<Account[]> {
    const query = new URLSearchParams({ user_ids: orgId, statuses: 'ACTIVE' });
    if (toolkit) {
      query.set('toolkit_slugs', toolkit);
    }
    const { items = [] } = await call<{ items?: Account[] }>('GET', `/connected_accounts?${query}`);

    return items;
  }

  async function authConfig(toolkit: string): Promise<string> {
    const found = await call<{ items?: { id: string }[] }>('GET', `/auth_configs?${new URLSearchParams({ toolkit_slug: toolkit })}`);
    if (found.items?.[0]) {
      return found.items[0].id;
    }
    const made = await call<{ auth_config: { id: string } }>('POST', '/auth_configs', { toolkit: { slug: toolkit }, auth_config: { type: 'use_composio_managed_auth' } });

    return made.auth_config.id;
  }

  const toolkitOf = (raw: RawToolkit, connected: Set<string>): Toolkit => ({
    slug: raw.slug,
    name: raw.name ?? raw.slug,
    description: raw.meta?.description ?? '',
    logo: raw.meta?.logo ?? null,
    category: bucketOf(raw),
    recommended: RECOMMENDED.includes(raw.slug),
    connected: connected.has(raw.slug)
  });

  return {
    async list(orgId, { search, category }: ToolkitFilter) {
      const query = new URLSearchParams({ limit: String(CATALOG_LIMIT) });
      if (search) {
        query.set('search', search);
      }
      const [{ items = [] }, accounts] = await Promise.all([call<{ items?: RawToolkit[] }>('GET', `/toolkits?${query}`), accountsOf(orgId)]);
      const connected = new Set(accounts.flatMap((account) => account.toolkit?.slug ?? []));

      return items
        .map((raw) => toolkitOf(raw, connected))
        .filter((toolkit) => category === Category.All || toolkit.category === category)
        .sort((a, b) => rankOf(a.slug) - rankOf(b.slug));
    },

    async startConnect(orgId, toolkit, connectedBy, callbackUrl) {
      const link = await call<{ redirect_url: string }>('POST', '/connected_accounts/link', { auth_config_id: await authConfig(toolkit), user_id: orgId, alias: connectedBy, callback_url: callbackUrl });

      return { redirectUrl: link.redirect_url };
    },

    async disconnect(orgId, toolkit) {
      for (const account of await accountsOf(orgId, toolkit)) {
        await call('DELETE', `/connected_accounts/${account.id}`);
      }
    }
  };
}
