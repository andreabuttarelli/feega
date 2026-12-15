import { describe, expect, it, vi } from 'vitest';
import { composioApps } from './composio-apps';

type Call = [string, RequestInit | undefined];

function fake(answers: Record<string, unknown>) {
  const fetcher = vi.fn(async (url: string) => {
    const key = Object.keys(answers).find((path) => url.includes(path));
    return new Response(JSON.stringify(key ? answers[key] : {}), { status: key ? 200 : 404 });
  });

  return { fetcher: fetcher as unknown as typeof fetch, calls: () => fetcher.mock.calls as unknown as Call[] };
}

describe('composioApps', () => {
  it('searches only the apps the team connected', async () => {
    const { fetcher, calls } = fake({
      '/connected_accounts': { items: [{ toolkit: { slug: 'posthog' } }, { toolkit: { slug: 'figma' } }] },
      '/tools?': { items: [{ slug: 'POSTHOG_QUERY', toolkit: { slug: 'posthog' }, description: 'Run a query', input_parameters: { type: 'object' } }] }
    });

    const tools = await composioApps({ apiKey: 'k', fetcher }).search('org-1', 'pageviews');

    expect(tools).toEqual([{ slug: 'POSTHOG_QUERY', app: 'posthog', description: 'Run a query', input: { type: 'object' } }]);
    const url = new URL(calls()[1][0]);
    expect(url.searchParams.get('toolkit_slug')).toBe('posthog,figma');
    expect(url.searchParams.get('query')).toBe('pageviews');
    expect(new URL(calls()[0][0]).searchParams.get('user_ids')).toBe('org-1');
  });

  it('asks nothing more when the team has no app', async () => {
    const { fetcher, calls } = fake({ '/connected_accounts': { items: [] } });

    expect(await composioApps({ apiKey: 'k', fetcher }).search('org-1', 'x')).toEqual([]);
    expect(calls()).toHaveLength(1);
  });

  it('runs a tool as the team and returns its data, or the reason it failed', async () => {
    const ok = fake({ '/tools/execute/POSTHOG_QUERY': { successful: true, data: { views: 120 } } });
    const failed = fake({ '/tools/execute/POSTHOG_QUERY': { successful: false, error: 'not connected' } });

    expect(await composioApps({ apiKey: 'k', fetcher: ok.fetcher }).run('org-1', 'POSTHOG_QUERY', { q: 1 })).toEqual({ views: 120 });
    expect(JSON.parse(ok.calls()[0][1]!.body as string)).toMatchObject({ user_id: 'org-1', arguments: { q: 1 } });
    await expect(composioApps({ apiKey: 'k', fetcher: failed.fetcher }).run('org-1', 'POSTHOG_QUERY', {})).rejects.toThrow('not connected');
  });
});
