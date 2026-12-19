import { beforeEach, describe, expect, it, vi } from 'vitest';
import { json } from '@sveltejs/kit';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  call: null as unknown,
  seatCount: vi.fn(async () => 0)
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/subscription/store', async () => {
  const { syncedRow } = await import('$lib/server/subscription/testing/synced-row');

  const rowOf = async () => {
    const seats = await mocks.seatCount();

    return seats ? syncedRow({ item_quantity: seats }) : null;
  };

  return { subscriptionStore: () => ({ ofOrg: rowOf }) };
});
vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => (mocks.call ? { call: mocks.call } : { error: json({ error: 'unauthorized' }, { status: 401 }) })
}));

import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { GET } from './+server';

const ORG = 'org-1';

const as = (userId: string, roles: Record<string, string>) => {
  const rows = Object.entries(roles).map(([user_id, role]) => ({ org_id: ORG, user_id, role }));
  mocks.call = { supabase: fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], orgs_members: rows }), user: { id: userId }, orgId: ORG };
};

const get = () => GET({ request: new Request('https://oh.feega.app/api/v1/cloud/plan') } as never);

beforeEach(() => {
  mocks.call = null;
  mocks.seatCount.mockResolvedValue(0);
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.FREE_CLOUD_UNTIL = '';
});

describe('GET /api/v1/cloud/plan', () => {
  it('answers 401 without credentials', async () => {
    expect((await get()).status).toBe(401);
  });

  it('tells a lone owner they need Feega Cloud to share, by link or with collaborators only', async () => {
    as('owner-1', { 'owner-1': 'owner' });

    expect(await (await get()).json()).toEqual({ state: 'solo_free', editors: 1, seats: 0, shareLink: false, shareOrg: false });
  });

  it('tells an editor of an unpaid team they cannot share', async () => {
    as('ada', { 'owner-1': 'owner', ada: 'developer' });

    expect(await (await get()).json()).toMatchObject({ state: 'team_unpaid', shareLink: false, shareOrg: false });
  });

  it('tells an editor of a paid team they can share both ways', async () => {
    mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
    mocks.seatCount.mockResolvedValue(2);
    as('ada', { 'owner-1': 'owner', ada: 'developer' });

    expect(await (await get()).json()).toEqual({ state: 'team_paid', editors: 2, seats: 2, shareLink: true, shareOrg: true });
  });
});

describe('GET /api/v1/cloud/plan during the free Cloud period', () => {
  it('tells every editor they can share, however large the team', async () => {
    delete mocks.env.FREE_CLOUD_UNTIL;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-11T12:00:00Z'));
    as('u2', { u1: 'owner', u2: 'developer', u3: 'admin' });

    const body = await (await get()).json();
    vi.useRealTimers();

    expect(body).toMatchObject({ state: 'free_team', shareLink: true, shareOrg: true });
  });
});
