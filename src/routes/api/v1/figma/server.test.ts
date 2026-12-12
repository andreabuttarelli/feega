import { describe, expect, it, vi } from 'vitest';
import { FigmaPortError, type FigmaPort } from '$lib/server/figma/port';
import { STYLES_FIXTURE } from '$lib/server/figma/fixtures';

const memberships = vi.hoisted(() => ({
  byUser: {
    ada: [{ org: { id: 'org-a', name: 'Team A', slug: 'a' }, role: 'developer' }],
    bob: [{ org: { id: 'org-b', name: 'Team B', slug: 'b' }, role: 'developer' }],
    lia: [{ org: { id: 'org-limited', name: 'Team L', slug: 'l' }, role: 'developer' }],
    eve: [{ org: { id: 'org-a', name: 'Team A', slug: 'a' }, role: 'content_editor' }]
  } as Record<string, unknown[]>
}));

const connections = vi.hoisted(() => ({ byOrg: { 'org-a': 'Ada' } as Record<string, string> }));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async (_db: unknown, userId: string) => memberships.byUser[userId] ?? [] }));
vi.mock('$lib/server/db/client', () => ({ createUserDb: () => ({}) }));
vi.mock('$lib/server/nav-cache', () => ({ verifiedToken: async (_db: unknown, token: string) => (token in memberships.byUser ? { id: token, email: `${token}@x.test`, user_metadata: { full_name: token.toUpperCase() } } : null) }));

const port: FigmaPort = {
  connection: async (org) => (connections.byOrg[org] ? { connectedBy: connections.byOrg[org] } : null),
  startConnect: async (org, by) => ({ redirectUrl: `https://connect.test/${org}/${by}` }),
  disconnect: async (org) => void delete connections.byOrg[org],
  extractStyles: async (org) => {
    if (org === 'org-limited') {
      throw new FigmaPortError('Rate limit exceeded', 429);
    }
    if (!connections.byOrg[org]) {
      throw new FigmaPortError('none', 409);
    }

    return STYLES_FIXTURE;
  },
  localVariables: async () => {
    throw new FigmaPortError('enterprise', 403);
  }
};
vi.mock('$lib/server/figma/instance', () => ({ figmaPort: () => port }));

const root = await import('./+server');
const tokens = await import('./tokens/+server');

type Handler = (e: unknown) => Promise<Response>;
const call = (handler: unknown, method: string, token: string, path = '', body?: unknown, search = '') => {
  const url = new URL(`https://feega.test/api/v1/figma${path}${search}`);
  const request = new Request(url, { method, headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });

  return (handler as Handler)({ request, url });
};

const LINK = 'https://www.figma.com/design/AbC123xyz/File';

describe('/api/v1/figma', () => {
  it('lets a member of team A use the connection of team A', async () => {
    const res = await call(tokens.POST, 'POST', 'ada', '/tokens', { file: LINK });

    expect(res.status).toBe(200);
    expect((await res.json()).tokens.length).toBeGreaterThan(0);
  });

  it('does not give team B the connection of team A', async () => {
    const res = await call(tokens.POST, 'POST', 'bob', '/tokens', { file: LINK });

    expect(res.status).toBe(409);
  });

  it('refuses a caller who names a team they do not belong to', async () => {
    expect((await call(tokens.POST, 'POST', 'bob', '/tokens', { file: LINK }, '?org=org-a')).status).toBe(403);
    expect((await call(root.GET, 'GET', 'bob', '', undefined, '?org=org-a')).status).toBe(403);
  });

  it('shows who connected the team', async () => {
    const body = await (await call(root.GET, 'GET', 'eve')).json();

    expect(body).toMatchObject({ team: 'Team A', connected: true, connectedBy: 'Ada', canManage: false });
  });

  it('lets a developer start the connection and keeps the team as the Composio user', async () => {
    const res = await call(root.POST, 'POST', 'bob');

    expect(await res.json()).toEqual({ redirectUrl: 'https://connect.test/org-b/BOB' });
  });

  it('keeps a content editor from connecting or disconnecting', async () => {
    expect((await call(root.POST, 'POST', 'eve')).status).toBe(403);
    expect((await call(root.DELETE, 'DELETE', 'eve')).status).toBe(403);
  });

  it('keeps a content editor from importing tokens into code', async () => {
    expect((await call(tokens.POST, 'POST', 'eve', '/tokens', { file: LINK })).status).toBe(403);
  });

  it('refuses a request without a valid token', async () => {
    expect((await call(root.GET, 'GET', 'nobody')).status).toBe(401);
  });

  it('refuses a file link that is not Figma', async () => {
    expect((await call(tokens.POST, 'POST', 'ada', '/tokens', { file: 'https://example.com/x' })).status).toBe(400);
  });

  it('says Figma is limiting the team rather than unreachable', async () => {
    const res = await call(tokens.POST, 'POST', 'lia', '/tokens', { file: LINK });

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'figma_rate_limited' });
  });

  it('tells the user variables need Enterprise when it fell back to styles', async () => {
    const body = await (await call(tokens.POST, 'POST', 'ada', '/tokens', { file: LINK })).json();

    expect(body).toMatchObject({ outcome: 'styles', note: 'Variables need Figma Enterprise, imported styles.' });
  });
});
