import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ web: null as unknown, store: false, canBuy: true }));

vi.mock('$lib/server/api/bearer-page', () => ({
  ORG_PARAM: 'org',
  bearerOf: async () => ({ db: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'org-1' } }) }) }) }) }, user: { id: 'user-1' } })
}));
vi.mock('$lib/server/ai-credits/addon-store', () => ({ addOnStore: () => ({ ofOrg: async () => mocks.web }) }));
vi.mock('$lib/server/ai-credits/store-plan', () => ({ storePlanActive: async () => mocks.store }));
vi.mock('$lib/server/org-billing', () => ({ mayBill: async () => mocks.canBuy }));

import { GET } from './+server';

const call = async () => {
  const url = new URL('https://feega.test/api/v1/billing/credit-plan?org=org-1');
  const response = await (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });

  return (await response.json()).data;
};

beforeEach(() => {
  mocks.web = null;
  mocks.store = false;
  mocks.canBuy = true;
});

describe('GET /api/v1/billing/credit-plan', () => {
  it('lets a team with no plan buy', async () => {
    expect(await call()).toEqual({ orgId: 'org-1', canBuy: true, managedOn: null, costs: { machineHourCredits: 20, smallEditCredits: 2.5 } });
  });

  it('says a web plan is managed on the web', async () => {
    mocks.web = { id: 'sub_1' };

    expect((await call()).managedOn).toBe('web');
  });

  it('says a plan bought in the app is managed in the store', async () => {
    mocks.store = true;

    expect((await call()).managedOn).toBe('store');
  });
});
