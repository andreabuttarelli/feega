import type { Api } from './transport/relay';

export enum AppCategory {
  All = 'all',
  Productivity = 'productivity',
  Communication = 'communication',
  Design = 'design',
  Analytics = 'analytics',
  More = 'more'
}

export type AppRow = { slug: string; name: string; description: string; logo: string | null; category: AppCategory; recommended: boolean; connected: boolean };

export type AppsList = { team: string; canManage: boolean; toolkits: AppRow[] };

export const NOT_SIGNED_IN_APPS = 'Sign in to connect apps.';

export const APPS_UNREACHABLE = 'The apps are not answering. Try again in a moment.';

const HTTPS = 'https:';

const headers = (api: Api): Record<string, string> => ({ authorization: `Bearer ${api.token}`, 'content-type': 'application/json' });

async function answered<T>(reply: { ok: boolean; status: number; json: () => Promise<any> }): Promise<T> {
  const body = await reply.json().catch(() => ({}));
  if (!reply.ok) {
    throw new Error(APPS_UNREACHABLE);
  }

  return body as T;
}

export async function listApps(api: Api | null): Promise<AppsList> {
  if (!api) {
    throw new Error(NOT_SIGNED_IN_APPS);
  }

  return answered<AppsList>(await api.send(`${api.base}/api/v1/apps?search=&category=${AppCategory.All}`, { method: 'GET', headers: headers(api) }));
}

export async function startConnect(api: Api, toolkit: string): Promise<string> {
  const { redirectUrl } = await answered<{ redirectUrl: string }>(await api.send(`${api.base}/api/v1/apps`, { method: 'POST', headers: headers(api), body: JSON.stringify({ toolkit }) }));

  return redirectUrl;
}

export function connectUrl(url: string): string | null {
  try {
    return new URL(url).protocol === HTTPS ? url : null;
  } catch {
    return null;
  }
}

export const connectedFirst = (rows: AppRow[]): AppRow[] => [...rows.filter((row) => row.connected), ...rows.filter((row) => !row.connected)];

export const filterApps = (rows: AppRow[], search: string, category: AppCategory): AppRow[] => {
  const needle = search.trim().toLowerCase();

  return rows.filter((row) => (category === AppCategory.All || row.category === category) && (!needle || row.name.toLowerCase().includes(needle)));
};

export enum Mine {
  All = 'all',
  Connected = 'connected'
}

export type Section = { title: string; rows: AppRow[] };

type Wanted = { search: string; category: AppCategory; mine: Mine };

export const connectedCount = (rows: AppRow[]): number => rows.filter((row) => row.connected).length;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const byCategory = (rows: AppRow[]): Section[] => {
  const titles = [...new Set(rows.map((row) => row.category))];

  return titles.map((category) => ({ title: capital(category), rows: rows.filter((row) => row.category === category) }));
};

export function sectionsOf(rows: AppRow[], { search, category, mine }: Wanted): Section[] {
  const shown = filterApps(rows, search, category).filter((row) => mine === Mine.All || row.connected);
  const connected = shown.filter((row) => row.connected);
  const rest = shown.filter((row) => !row.connected);

  if (search.trim() !== '') {
    return shown.length === 0 ? [] : [{ title: '', rows: connectedFirst(shown) }];
  }

  const recommended = rest.filter((row) => row.recommended);
  const others = rest.filter((row) => !row.recommended);
  const sections: Section[] = [
    { title: 'Connected', rows: connected },
    { title: 'Recommended', rows: recommended },
    ...byCategory(others)
  ];

  return sections.filter((section) => section.rows.length > 0);
}
