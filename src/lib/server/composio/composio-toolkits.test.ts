import { ToolkitsFailure } from './toolkits-port';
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
  it('reads the current catalog shape and the team connection', async () => {
    const { fetcher } = fake({
      '/toolkits': { items: [{ slug: 'github', name: 'GitHub', meta: { description: 'Repos', logo: 'https://logos.test/github.png', categories: [{ id: 'developer-tools', name: 'Tools' }] } }] },
      '/connected_accounts': { items: [{ id: 'ca_1', toolkit: { slug: 'github' } }] }
    });

    const list = await composioToolkits({ apiKey: 'k', fetcher }).list('org-1', { search: '', category: Category.All });

    expect(list[0]).toMatchObject({ slug: 'github', name: 'GitHub', connected: true, category: Category.Productivity, description: 'Repos', logo: 'https://logos.test/github.png' });
  });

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

  it('refuses to call Composio when the project key is empty', async () => {
    const { fetcher } = fake({});
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(composioToolkits({ apiKey: ' \n', fetcher }).list('org-1', { search: '', category: Category.All })).rejects.toMatchObject({ kind: ToolkitsFailure.NotConfigured });

    expect(fetcher).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('COMPOSIO_API_KEY is empty'));
    logged.mockRestore();
  });

  it('logs the upstream status and message when Composio refuses the catalog', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ error: { message: 'Invalid API key: ak_**', status: 401 } }), { status: 401 }));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(composioToolkits({ apiKey: '  ak_live \n', fetcher: fetcher as unknown as typeof fetch }).list('org-1', { search: '', category: Category.All })).rejects.toThrow('Invalid API key: ak_**');

    const headers = fetcher.mock.calls[0][1];
    expect((headers.headers as Record<string, string>)['x-api-key']).toBe('ak_live');
    expect(logged.mock.calls.some(([line]) => String(line).includes('401') && String(line).includes('Invalid API key: ak_**'))).toBe(true);
    logged.mockRestore();
  });
});
