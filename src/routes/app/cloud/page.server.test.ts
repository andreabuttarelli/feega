import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { CloudAccess } from '$lib/cloud/access';
import { OrgRoleName } from '$lib/org-roles';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  memberships: [] as { org: { id: string }; role: string }[],
  plan: { state: 'solo_free', editors: 1, seats: 0 } as { state: string; editors: number; seats: number }
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => mocks.memberships }));
vi.mock('$lib/server/cloud/plan', async (original) => ({ ...(await original<object>()), planOf: async () => mocks.plan }));

const { load } = await import('./+page.server');

const OWNER = { org: { id: 'org-1' }, role: OrgRoleName.Owner };
const MEMBER = { org: { id: 'org-1' }, role: OrgRoleName.Member };
const VIEWER = { org: { id: 'org-1' }, role: OrgRoleName.Viewer };

const run = (user: { id: string } | null) =>
  (load as any)({
    url: new URL('https://oh.feega.app/app/cloud/open?repo=a/b'),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: user ? {} : null, user }), db: async () => ({}) }
  });

const USER = { id: 'u1', email: 'marta@dazero.co' };

beforeEach(() => {
  mocks.env.CLOUD_INVITES = 'marta@dazero.co';
  mocks.env.CLOUD_ORG_IDS = '';
  mocks.memberships = [OWNER];
  mocks.plan = { state: 'solo_free', editors: 1, seats: 0 };
});

describe('cloud page', () => {
  it('opens Feega Cloud to any signed-in user, with no invite', async () => {
    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('opens it to a user who has no org yet', async () => {
    mocks.memberships = [];

    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('opens it to the owner of a team that has not subscribed', async () => {
    mocks.plan = { state: 'team_unpaid', editors: 3, seats: 0 };

    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('asks an editor of an unpaid team for seats and says how many editors there are', async () => {
    mocks.memberships = [MEMBER];
    mocks.plan = { state: 'team_unpaid', editors: 3, seats: 0 };

    expect(await run(USER)).toEqual({ access: CloudAccess.SeatsRequired, editors: 3 });
  });

  it('opens it to a viewer of an unpaid team, viewers are free', async () => {
    mocks.memberships = [VIEWER];
    mocks.plan = { state: 'team_unpaid', editors: 3, seats: 0 };

    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('opens it to a member of a paid team', async () => {
    mocks.memberships = [MEMBER];
    mocks.plan = { state: 'team_paid', editors: 3, seats: 3 };

    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('is a 404 for a user who is on neither list', async () => {
    mocks.env.CLOUD_INVITES = '';
    mocks.env.CLOUD_ORG_IDS = '';

    const error = await run(USER).catch((e: unknown) => e);

    expect(isHttpError(error, 404)).toBe(true);
  });

  it('is a 404 for a user whose org is not listed, even with others listed', async () => {
    mocks.env.CLOUD_INVITES = 'someone@else.co';
    mocks.env.CLOUD_ORG_IDS = 'org-9';

    expect(isHttpError(await run(USER).catch((e: unknown) => e), 404)).toBe(true);
  });

  it('opens for a user whose org is on CLOUD_ORG_IDS', async () => {
    mocks.env.CLOUD_INVITES = '';
    mocks.env.CLOUD_ORG_IDS = 'org-1';

    expect((await run(USER)).access).toBe(CloudAccess.Open);
  });

  it('sends a signed-out visitor to login and back', async () => {
    const error = await run(null).catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect((error as { location: string }).location).toBe('/login?next=%2Fapp%2Fcloud%2Fopen%3Frepo%3Da%2Fb');
  });
});
