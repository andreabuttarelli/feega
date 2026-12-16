import { describe, expect, it, vi } from 'vitest';
import { Category } from '$lib/server/composio/categories';
import { ToolkitsError, ToolkitsFailure, type ToolkitsPort } from '$lib/server/composio/toolkits-port';
import type { AppsPort } from '$lib/server/mcp/ports';

const memberships = vi.hoisted(() => ({
  byUser: {
    ada: [{ org: { id: 'org-a', name: 'Team A', slug: 'a' }, role: 'developer' }],
    eve: [{ org: { id: 'org-a', name: 'Team A', slug: 'a' }, role: 'content_editor' }]
  } as Record<string, unknown[]>
}));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async (_db: unknown, userId: string) => memberships.byUser[userId] ?? [] }));
vi.mock('$lib/server/db/client', () => ({ createUserDb: () => ({}) }));
vi.mock('$lib/server/nav-cache', () => ({ verifiedToken: async (_db: unknown, token: string) => (token in memberships.byUser ? { id: token, email: `${token}@x.test`, user_metadata: { full_name: token.toUpperCase() } } : null) }));

const seen: unknown[] = [];

const toolkits: ToolkitsPort = {
  list: async (org, filter) => (seen.push([org, filter]), [{ slug: 'slack', name: 'Slack', description: 'Chat', logo: null, category: Category.Communication, recommended: false, connected: true }]),
  startConnect: async (org, toolkit, by, callback) => ({ redirectUrl: `https://connect.test/${org}/${toolkit}/${by}?back=${callback}` }),
  disconnect: async (org, toolkit) => void seen.push(['disconnect', org, toolkit])
};

const apps: AppsPort = {
  search: async (org, query) => (org === 'org-a' ? [{ slug: 'POSTHOG_QUERY', app: 'posthog', description: query, input: {} }] : []),
  run: async (_org, tool, args) => ({ tool, args })
};

vi.mock('$lib/server/composio/instance', () => ({ toolkitsPort: () => toolkits, appsPort: () => apps }));

const root = await import('./+server');
const tools = await import('./tools/+server');
const run = await import('./run/+server');

type Handler = (e: unknown) => Promise<Response>;
const call = (handler: unknown, method: string, token: string, path = '', body?: unknown, search = '') => {
  const url = new URL(`https://feega.test/api/v1/apps${path}${search}`);
  const request = new Request(url, { method, headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });

  return (handler as Handler)({ request, url });
};

describe('/api/v1/apps failures', () => {
  it.each([
    [ToolkitsFailure.NotConfigured, 503, 'apps_not_configured'],
    [ToolkitsFailure.Unavailable, 502, 'apps_unavailable']
  ])('answers %s with %i %s', async (kind, status, error) => {
    const list = vi.spyOn(toolkits, 'list').mockRejectedValueOnce(new ToolkitsError('x', 502, kind));

    const res = await call(root.GET, 'GET', 'ada');

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error });
    list.mockRestore();
  });
});

describe('/api/v1/apps', () => {
  it('lists the toolkits of the team with the search and category asked', async () => {
    const res = await call(root.GET, 'GET', 'ada', '', undefined, '?search=sl&category=communication');

    expect((await res.json()).toolkits[0]).toMatchObject({ slug: 'slack', connected: true });
    expect(seen).toContainEqual(['org-a', { search: 'sl', category: 'communication' }]);
  });

  it('lists a content editor the toolkits but does not let them manage', async () => {
    expect(await (await call(root.GET, 'GET', 'eve')).json()).toMatchObject({ canManage: false });
    expect(await (await call(root.GET, 'GET', 'ada')).json()).toMatchObject({ canManage: true });
  });

  it('starts a connection for the team and comes back to the app', async () => {
    const body = await (await call(root.POST, 'POST', 'ada', '', { toolkit: 'slack' })).json();

    expect(body.redirectUrl).toBe('https://connect.test/org-a/slack/ADA?back=https://feega.test/app');
  });

  it('refuses a connection without a toolkit', async () => {
    expect((await call(root.POST, 'POST', 'ada', '', {})).status).toBe(400);
  });

  it('disconnects a toolkit of the team', async () => {
    const res = await call(root.DELETE, 'DELETE', 'ada', '', undefined, '?toolkit=slack');

    expect(res.status).toBe(200);
    expect(seen).toContainEqual(['disconnect', 'org-a', 'slack']);
  });

  it('keeps a content editor from connecting, disconnecting or running tools', async () => {
    expect((await call(root.POST, 'POST', 'eve', '', { toolkit: 'slack' })).status).toBe(403);
    expect((await call(root.DELETE, 'DELETE', 'eve', '', undefined, '?toolkit=slack')).status).toBe(403);
    expect((await call(run.POST, 'POST', 'eve', '/run', { tool: 'X', arguments: {} })).status).toBe(403);
  });

  it('finds the tools of the connected apps of the team', async () => {
    const body = await (await call(tools.GET, 'GET', 'ada', '/tools', undefined, '?query=pageviews')).json();

    expect(body.tools).toEqual([{ slug: 'POSTHOG_QUERY', app: 'posthog', description: 'pageviews', input: {} }]);
  });

  it('runs a tool as the team', async () => {
    const body = await (await call(run.POST, 'POST', 'ada', '/run', { tool: 'POSTHOG_QUERY', arguments: { q: 1 } })).json();

    expect(body).toEqual({ data: { tool: 'POSTHOG_QUERY', args: { q: 1 } } });
  });

  it('refuses a request without a valid token', async () => {
    expect((await call(root.GET, 'GET', 'nobody')).status).toBe(401);
  });
});
