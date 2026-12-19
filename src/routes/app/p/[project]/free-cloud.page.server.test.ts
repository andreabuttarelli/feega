import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CloudAccess } from '$lib/cloud/access';
import { OrgRoleName } from '$lib/org-roles';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  memberships: [] as { org: { id: string }; role: string }[]
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/subscription/store', () => ({ subscriptionStore: () => ({ ofOrg: async () => null }) }));
vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: async () => mocks.memberships }));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';

const { load } = await import('./+page.server');

const ORG = 'org-1';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const members = (...roles: string[]) => roles.map((role, i) => ({ org_id: ORG, user_id: `u${i}`, role }));

const open = (project: string, ...roles: string[]) => {
  mocks.memberships = [{ org: { id: ORG }, role: roles[0] === 'viewer' ? OrgRoleName.Viewer : OrgRoleName.Owner }];

  return (load as any)({
    params: { project },
    url: new URL(`https://oh.feega.app/app/p/${project}`),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: {}, user: { id: 'u0' } }), db: async () => fakeDb({ orgs_members: members(...roles), team_projects: [{ id: PROJECT, org_id: ORG, repo: 'a/b' }] }) }
  });
};

const asMember = async (...roles: string[]) => {
  mocks.memberships = [{ org: { id: ORG }, role: OrgRoleName.Developer }];

  return (load as any)({
    params: { project: 'a--b' },
    url: new URL('https://oh.feega.app/app/p/a--b'),
    cookies: { get: () => undefined },
    locals: { safeGetSession: async () => ({ session: {}, user: { id: 'u1' } }), db: async () => fakeDb({ orgs_members: members(...roles), team_projects: [{ id: PROJECT, org_id: ORG, repo: 'a/b' }] }) }
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-11T12:00:00Z'));
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
});

afterEach(() => vi.useRealTimers());

describe('Feega Cloud on a free team', () => {
  it('opens for any number of editors and viewers, with no banner', async () => {
    const entry = await open('a--b', 'owner', 'developer', 'admin', 'viewer', 'viewer');

    expect(entry).toMatchObject({ access: CloudAccess.Open, freeDaysLeft: null, teamBanner: null });
  });

  it('opens for a member editor of a three editor team', async () => {
    expect((await asMember('owner', 'developer', 'admin')).access).toBe(CloudAccess.Open);
  });

  it('warns during the last 14 days', async () => {
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));

    expect(await open('a--b', 'owner')).toMatchObject({ access: CloudAccess.Open, freeDaysLeft: 10 });
  });

  it('falls back to today the day the period ends: a member editor of a team of two needs seats', async () => {
    vi.setSystemTime(new Date('2027-02-11T12:00:00Z'));

    expect(await asMember('owner', 'developer')).toMatchObject({ access: CloudAccess.SeatsRequired, freeDaysLeft: null });
  });

  it('follows FREE_CLOUD_UNTIL moved in the environment', async () => {
    mocks.env.FREE_CLOUD_UNTIL = '2027-06-01';
    vi.setSystemTime(new Date('2027-03-01T12:00:00Z'));

    expect((await asMember('owner', 'developer')).access).toBe(CloudAccess.Open);
  });
});
