import { describe, expect, it, vi } from 'vitest';

const memberships = vi.hoisted(() => ({ list: [{ org: { id: 'org-1' }, role: 'developer' }] as unknown[] }));
const hub = vi.hoisted(() => ({ pullOf: vi.fn() }));
const teamGithubOf = vi.hoisted(() => vi.fn());

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => memberships.list }));
vi.mock('$lib/server/db/client', () => ({ createUserDb: () => ({}) }));
vi.mock('$lib/server/nav-cache', () => ({ verifiedToken: async (_db: unknown, token: string) => (token === 'good' ? { id: 'u1' } : null) }));
vi.mock('$lib/server/github-account/team-live', () => ({ teamGithubOf }));

const { GET } = await import('./+server');

const PULL = { number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', mergeable: false, state: 'dirty' };

const get = (query: string, token?: string) => {
  const url = `https://feega.test/api/v1/me/github/pull${query}`;

  return (GET as (e: unknown) => Promise<Response>)({ url: new URL(url), request: new Request(url, { headers: token ? { authorization: `Bearer ${token}` } : {} }) });
};

describe('GET /api/v1/me/github/pull', () => {
  it('answers the open pull request of the branch from the team GitHub connection', async () => {
    teamGithubOf.mockResolvedValue(hub);
    hub.pullOf.mockResolvedValue(PULL);

    const res = await get('?repo=ada/shop&branch=feat', 'good');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pull: PULL });
    expect(teamGithubOf).toHaveBeenCalledWith('org-1');
    expect(hub.pullOf).toHaveBeenCalledWith('ada/shop', 'feat');
  });

  it('answers no pull request when the team has not connected GitHub', async () => {
    teamGithubOf.mockResolvedValue(null);

    const res = await get('?repo=ada/shop&branch=feat', 'good');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ pull: null });
  });

  it('refuses a repo that is not owner/name and a missing branch', async () => {
    expect((await get('?repo=../etc&branch=feat', 'good')).status).toBe(400);
    expect((await get('?repo=ada/shop', 'good')).status).toBe(400);
  });

  it('answers 502 when GitHub fails, so the editor keeps quiet', async () => {
    teamGithubOf.mockResolvedValue(hub);
    hub.pullOf.mockRejectedValue(new Error('GitHub GET /repos: 500'));

    expect((await get('?repo=ada/shop&branch=feat', 'good')).status).toBe(502);
  });

  it('answers 404 to a caller who belongs to no team', async () => {
    memberships.list = [];

    expect((await get('?repo=ada/shop&branch=feat', 'good')).status).toBe(404);
    memberships.list = [{ org: { id: 'org-1' }, role: 'developer' }];
  });

  it('refuses a caller without a valid token', async () => {
    expect((await get('?repo=ada/shop&branch=feat')).status).toBe(401);
    expect((await get('?repo=ada/shop&branch=feat', 'bad')).status).toBe(401);
  });
});
