import { beforeEach, describe, expect, it, vi } from 'vitest';

const privateEnv = vi.hoisted(() => ({}) as Record<string, string>);

type Facts = { web: unknown; store: boolean; trial: { credits_left: number; ends_at: string | null; paid: boolean }; role: string | null; visible: boolean; subscription: Record<string, unknown> | null; rpcCalls: string[] };

const facts = vi.hoisted(() => ({ web: null, store: false, trial: { credits_left: 0, ends_at: null, paid: false }, role: 'owner', visible: true, subscription: null, rpcCalls: [] }) as Facts);

const PAID_PRICE = 'price_cloud';
const DAY_MS = 86_400_000;

const tableOf = (table: string) => {
  const rows: Record<string, () => unknown> = {
    orgs: () => (facts.visible ? { id: 'org-1' } : null),
    orgs_members: () => (facts.role ? { role: facts.role } : null),
    billing_subscriptions: () => facts.subscription
  };
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.in = async () => ({ data: facts.role ? [{ role: facts.role }] : [], error: null });
  chain.maybeSingle = async () => ({ data: rows[table]?.() ?? null, error: null });

  return chain;
};

vi.mock('$env/dynamic/private', () => ({ env: privateEnv }));
vi.mock('$lib/server/api/bearer-page', () => ({
  ORG_PARAM: 'org',
  bearerOf: async () => ({
    db: {
      from: tableOf,
      rpc: async (name: string) => {
        facts.rpcCalls.push(name);

        return { data: [facts.trial], error: null };
      }
    },
    user: { id: 'user-1' }
  })
}));
vi.mock('$lib/server/ai-credits/addon-store', () => ({ addOnStore: () => ({ ofOrg: async () => facts.web }) }));
vi.mock('$lib/server/ai-credits/store-plan', () => ({ storePlanActive: async () => facts.store }));

import { GET } from './+server';

const respond = async () => {
  const url = new URL('https://feega.test/api/v1/billing/credit-plan?org=org-1');

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });
};

const call = async () => (await (await respond()).json()).data;

const proSubscription = () => ({ org_id: 'org-1', id: 'sub_1', customer_id: 'cus_1', status: 'active', price_id: PAID_PRICE, item_quantity: 2, editors: 2, trial_end: null, cancel_at: null, cancel_at_period_end: false, period_end: new Date(Date.now() + DAY_MS).toISOString(), payment_failed_at: null });

const creditsOff = () => {
  delete privateEnv.FEEGA_AI_ENABLED;
};

beforeEach(() => {
  for (const key of Object.keys(privateEnv)) {
    delete privateEnv[key];
  }
  Object.assign(privateEnv, { FEEGA_AI_ENABLED: '1', FEEGA_AI_UPSTREAM_KEY: 'sk-test', STRIPE_PRICE_CLOUD_MONTHLY: PAID_PRICE, FREE_CLOUD_UNTIL: '' });
  Object.assign(facts, { web: null, store: false, trial: { credits_left: 0, ends_at: null, paid: false }, role: 'owner', visible: true, subscription: null, rpcCalls: [] });
});

describe('GET /api/v1/billing/credit-plan', () => {
  it('answers not found while AI credits are off and the team has no plan', async () => {
    creditsOff();

    const response = await respond();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_open' });
  });

  it('lets a team with no plan buy', async () => {
    expect(await call()).toEqual({ orgId: 'org-1', canBuy: true, managedOn: null, costs: { machineHourCredits: 20, smallEditCredits: 2.5, trialCredits: 100, planCredits: { 'app.feega.mobile.credits.s.monthly': 1300, 'app.feega.mobile.credits.m.monthly': 3250, 'app.feega.mobile.credits.l.monthly': 6500 } }, trial: { hours: 5, hoursLeft: 0, active: false, endsAt: null } });
  });

  it('says a web plan is managed on the web', async () => {
    facts.web = { id: 'sub_1' };

    expect((await call()).managedOn).toBe('web');
  });

  it('says a plan bought in the app is managed in the store', async () => {
    facts.store = true;

    expect((await call()).managedOn).toBe('store');
  });

  it('says the trial in hours of cloud machine while it lasts', async () => {
    facts.trial = { credits_left: 190, ends_at: '2027-01-01T00:00:00Z', paid: false };

    expect((await call()).trial).toEqual({ hours: 5, hoursLeft: 9, active: true, endsAt: '2027-01-01T00:00:00Z' });
  });

  it('says a Pro team is managed on the web while credits are off', async () => {
    creditsOff();
    facts.subscription = proSubscription();

    const response = await respond();
    const { data } = await response.json();

    expect(response.status).toBe(200);
    expect(data).toMatchObject({ orgId: 'org-1', canBuy: true, managedOn: 'web', trial: { hours: 5, hoursLeft: 0, active: false, endsAt: null } });
    expect(data.costs.machineHourCredits).toBe(20);
    expect(facts.rpcCalls).toEqual([]);
  });

  it('says a Pro team is managed on the web while credits are on and it has none', async () => {
    facts.subscription = proSubscription();

    expect((await call()).managedOn).toBe('web');
  });

  it('says a Pro editor who cannot bill is managed on the web', async () => {
    creditsOff();
    facts.subscription = proSubscription();
    facts.role = 'editor';

    const { data } = await (await respond()).json();

    expect(data).toMatchObject({ canBuy: false, managedOn: 'web' });
  });

  it('says a bypass team is managed on the web while credits are off', async () => {
    creditsOff();
    privateEnv.CLOUD_ORG_IDS = 'org-1';

    expect((await call()).managedOn).toBe('web');
  });

  it('tells a non member of a Pro team nothing while credits are off', async () => {
    creditsOff();
    facts.subscription = proSubscription();
    facts.visible = false;
    facts.role = null;

    const response = await respond();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'not_open' });
  });

  it('answers a non member the same as an unknown team while credits are on', async () => {
    facts.subscription = proSubscription();
    facts.visible = false;
    facts.role = null;

    const response = await respond();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'no_organization' });
  });

  it('keeps a lapsed Pro team closed while credits are off', async () => {
    creditsOff();
    facts.subscription = { ...proSubscription(), status: 'canceled' };

    expect((await respond()).status).toBe(404);
  });
});
