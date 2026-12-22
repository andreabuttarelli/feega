import { beforeEach, describe, expect, it, vi } from 'vitest';

const privateEnv = vi.hoisted(() => ({}) as Record<string, string>);

const mocks = vi.hoisted(() => ({ web: null as unknown, store: false, canBuy: true, trial: { credits_left: 0, ends_at: null as string | null, paid: false } }));

vi.mock('$env/dynamic/private', () => ({ env: privateEnv }));
vi.mock('$lib/server/api/bearer-page', () => ({
  ORG_PARAM: 'org',
  bearerOf: async () => ({ db: { rpc: async () => ({ data: [mocks.trial], error: null }), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'org-1' } }) }) }) }) }, user: { id: 'user-1' } })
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
  Object.assign(privateEnv, { FEEGA_AI_ENABLED: '1', FEEGA_AI_UPSTREAM_KEY: 'sk-test' });
  mocks.web = null;
  mocks.store = false;
  mocks.canBuy = true;
  mocks.trial = { credits_left: 0, ends_at: null, paid: false };
});

describe('GET /api/v1/billing/credit-plan', () => {
  it('answers not found while AI credits are off', async () => {
    delete privateEnv.FEEGA_AI_ENABLED;
    const url = new URL('https://feega.test/api/v1/billing/credit-plan?org=org-1');
    const response = await (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });

    expect(response.status).toBe(404);
  });

  it('lets a team with no plan buy', async () => {
    expect(await call()).toEqual({ orgId: 'org-1', canBuy: true, managedOn: null, costs: { machineHourCredits: 20, smallEditCredits: 2.5, trialCredits: 300, planCredits: { 'app.feega.mobile.credits.s.monthly': 1300, 'app.feega.mobile.credits.m.monthly': 3250, 'app.feega.mobile.credits.l.monthly': 6500 } }, trial: { hours: 15, hoursLeft: 0, active: false, endsAt: null } });
  });

  it('says a web plan is managed on the web', async () => {
    mocks.web = { id: 'sub_1' };

    expect((await call()).managedOn).toBe('web');
  });

  it('says a plan bought in the app is managed in the store', async () => {
    mocks.store = true;

    expect((await call()).managedOn).toBe('store');
  });

  it('says the trial in hours of cloud machine while it lasts', async () => {
    mocks.trial = { credits_left: 190, ends_at: '2027-01-01T00:00:00Z', paid: false };

    expect((await call()).trial).toEqual({ hours: 15, hoursLeft: 9, active: true, endsAt: '2027-01-01T00:00:00Z' });
  });
});
