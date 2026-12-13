import { describe, expect, it, vi } from 'vitest';

const openPullFor = vi.fn();
const memberships = vi.hoisted(() => ({ list: [{ org: { id: 'org-1' }, role: 'developer' }] as unknown[] }));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => memberships.list }));
vi.mock('$lib/server/db/client', () => ({ createUserDb: () => ({}) }));
vi.mock('$lib/server/nav-cache', () => ({ verifiedToken: async (_db: unknown, token: string) => (token === 'good' ? { id: 'u1' } : null) }));
vi.mock('$lib/server/github-account/team-live', () => ({ teamHubOf: async (orgId: string) => ({ orgId }) }));
vi.mock('$lib/server/github-account/open-pull', () => ({ openPullFor: (...args: unknown[]) => openPullFor(...args) }));

const { POST } = await import('./+server');

const post = (token?: string, body: unknown = { repo: 'acme/shop' }) =>
  (POST as (e: unknown) => Promise<Response>)({
    url: new URL('https://feega.test/api/v1/me/github/pulls'),
    request: new Request('https://feega.test/api/v1/me/github/pulls', { method: 'POST', body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} })
  });

describe('POST /api/v1/me/github/pulls', () => {
  it('opens the pull request with the GitHub of the caller team and answers what it answered', async () => {
    openPullFor.mockResolvedValue({ status: 200, body: { url: 'https://github.com/acme/shop/pull/4', number: 4 } });

    const res = await post('good');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: 'https://github.com/acme/shop/pull/4', number: 4 });
    expect(openPullFor).toHaveBeenCalledWith({ orgId: 'org-1' }, { repo: 'acme/shop' });
  });

  it('passes a refusal through with its status', async () => {
    openPullFor.mockResolvedValue({ status: 409, body: { error: 'github_not_connected', message: 'Connect GitHub' } });

    expect((await post('good')).status).toBe(409);
  });

  it('refuses a role that cannot use the team GitHub', async () => {
    memberships.list = [{ org: { id: 'org-1' }, role: 'viewer' }];
    openPullFor.mockClear();

    expect((await post('good')).status).toBe(403);
    expect(openPullFor).not.toHaveBeenCalled();
    memberships.list = [{ org: { id: 'org-1' }, role: 'developer' }];
  });

  it('answers 404 to a caller who belongs to no team', async () => {
    memberships.list = [];

    expect((await post('good')).status).toBe(404);
    memberships.list = [{ org: { id: 'org-1' }, role: 'developer' }];
  });

  it('refuses a caller without a valid token', async () => {
    expect((await post()).status).toBe(401);
    expect((await post('bad')).status).toBe(401);
  });
});
