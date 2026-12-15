import { describe, expect, it, vi } from 'vitest';
import { Category, composioToolkits } from './composio-toolkits';

type Call = [string, RequestInit | undefined];

function fake(answers: Record<string, unknown>) {
  const fetcher = vi.fn(async (url: string) => {
    const key = Object.keys(answers).find((path) => url.includes(path));
    return new Response(JSON.stringify(key ? answers[key] : {}), { status: key ? 200 : 404 });
  });

  return { fetcher: fetcher as unknown as typeof fetch, calls: () => fetcher.mock.calls as unknown as Call[] };
}

const toolkit = (slug: string, name: string, categories: string[]) => ({ slug, name, meta: { description: `${name} app`, logo: `https://logos.test/${slug}.png`, categories: categories.map((c) => ({ slug: c, name: c })) } });

const CATALOG = {
  '/toolkits': { items: [toolkit('googleanalytics', 'Google Analytics', ['analytics']), toolkit('slack', 'Slack', ['team chat']), toolkit('obscure', 'Obscure', ['weird']), toolkit('notion', 'Notion', ['productivity & project management'])] },
  '/connected_accounts': { items: [{ id: 'ca_1', toolkit: { slug: 'slack' } }] }
};

describe('composioToolkits', () => {
  it('lists toolkits with the connected state of the team and a category bucket', async () => {
    const { fetcher, calls } = fake(CATALOG);

    const list = await composioToolkits({ apiKey: 'k', fetcher }).list('org-1', { search: '', category: Category.All });

    expect(list.find((t) => t.slug === 'slack')).toMatchObject({ name: 'Slack', connected: true, category: Category.Communication, logo: 'https://logos.test/slack.png', description: 'Slack app' });
    expect(list.find((t) => t.slug === 'googleanalytics')).toMatchObject({ connected: false, category: Category.Analytics, recommended: true });
    expect(list.find((t) => t.slug === 'obscure')?.category).toBe(Category.More);
    expect(new URL(calls().find(([url]) => url.includes('/connected_accounts'))![0]).searchParams.get('user_ids')).toBe('org-1');
  });

  it('filters by category and passes the search through', async () => {
    const { fetcher, calls } = fake(CATALOG);

    const list = await composioToolkits({ apiKey: 'k', fetcher }).list('org-1', { search: 'sl', category: Category.Communication });

    expect(list.map((t) => t.slug)).toEqual(['slack']);
    expect(new URL(calls()[0][0]).searchParams.get('search')).toBe('sl');
  });

  it('starts a connection for the team and sends the user back', async () => {
    const { fetcher, calls } = fake({ '/auth_configs': { items: [{ id: 'ac_1' }] }, '/connected_accounts/link': { redirect_url: 'https://connect.test/x' } });

    const out = await composioToolkits({ apiKey: 'k', fetcher }).startConnect('org-1', 'slack', 'Ada', 'https://oh.feega.app/cli/apps-connected');

    expect(out).toEqual({ redirectUrl: 'https://connect.test/x' });
    const link = calls().find(([url]) => url.endsWith('/connected_accounts/link'))!;
    expect(JSON.parse(link[1]!.body as string)).toEqual({ auth_config_id: 'ac_1', user_id: 'org-1', alias: 'Ada', callback_url: 'https://oh.feega.app/cli/apps-connected' });
  });

  it('disconnects every account of that toolkit for the team', async () => {
    const { fetcher, calls } = fake({ '/connected_accounts?': { items: [{ id: 'ca_1' }, { id: 'ca_2' }] }, '/connected_accounts/ca_': {} });

    await composioToolkits({ apiKey: 'k', fetcher }).disconnect('org-1', 'slack');

    const deleted = calls().filter(([, init]) => init?.method === 'DELETE').map(([url]) => url.split('/').pop());
    expect(deleted).toEqual(['ca_1', 'ca_2']);
  });
});
