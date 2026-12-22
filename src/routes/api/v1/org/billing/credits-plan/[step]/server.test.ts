import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  offered: true,
  mayBill: vi.fn(),
  orgBillingById: vi.fn(),
  startPlan: vi.fn(),
  changePlan: vi.fn(),
  cancelPlan: vi.fn(),
  resumePlan: vi.fn(),
  ensureOrgCustomer: vi.fn(),
  customerCurrency: vi.fn(),
  storePlanActive: vi.fn()
}));

vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn(), checkApiKeyWriteAccess: vi.fn(() => undefined) }));
vi.mock('$lib/server/org-billing', () => ({ mayBill: mocks.mayBill, orgBillingById: mocks.orgBillingById }));
vi.mock('$lib/server/ai-credits/proxy-env', () => ({ offered: () => mocks.offered, notOffered: () => Response.json({ error: 'not_found' }, { status: 404 }) }));
vi.mock('$lib/server/ai-credits/store-plan', () => ({ storePlanActive: mocks.storePlanActive }));
vi.mock('$lib/server/ai-credits/plan-deps', () => ({ planDeps: async () => ({}) }));
vi.mock('$lib/server/ai-credits/plan-subscription', async (original) => ({
  ...(await original<object>()),
  startPlan: mocks.startPlan,
  changePlan: mocks.changePlan,
  cancelPlan: mocks.cancelPlan,
  resumePlan: mocks.resumePlan
}));
vi.mock('$lib/server/stripe', () => ({ ensureOrgCustomer: mocks.ensureOrgCustomer, customerCurrency: mocks.customerCurrency }));

import { POST } from './+server';
import { openOrg } from '$lib/server/cli-auth';
import { AddOnKind, plansOf } from '$lib/credit-plans';
import { PlanOutcome, PlanRefusal, PlanRefused } from '$lib/server/ai-credits/plan-subscription';

const MIDDLE = plansOf(AddOnKind.AiCredits)[1];

const call = (step: string, body: unknown = { plan: MIDDLE.id }) => {
  const url = new URL(`https://feega.test/api/v1/org/billing/credits-plan/${step}`);

  return (POST as (event: unknown) => Promise<Response>)({ request: new Request(url, { method: 'POST', body: JSON.stringify(body) }), url, params: { step } }).then(async (response) => ({ response, body: await response.json() }));
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.offered = true;
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: {}, user: { id: 'user-1', email: 'owner@feega.test' }, orgId: 'org-1', apiKey: undefined } } as never);
  mocks.mayBill.mockResolvedValue(true);
  mocks.orgBillingById.mockResolvedValue({ orgId: 'org-1', orgName: 'Acme', customerId: 'cus_1', subscriptionId: 'sub_pro' });
  mocks.ensureOrgCustomer.mockResolvedValue('cus_1');
  mocks.customerCurrency.mockResolvedValue(null);
  mocks.storePlanActive.mockResolvedValue(false);
});

describe('POST /api/v1/org/billing/credits-plan for a team with a plan bought in the app', () => {
  it.each(['subscribe', 'change'])('refuses %s with managed_in_store and starts nothing', async (step) => {
    mocks.storePlanActive.mockResolvedValue(true);

    const { response, body } = await call(step);

    expect(response.status).toBe(409);
    expect(body.error).toBe('managed_in_store');
    expect(mocks.startPlan).not.toHaveBeenCalled();
    expect(mocks.changePlan).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/org/billing/credits-plan/subscribe', () => {
  it('answers the checkout link for the plan, for a team that already has Pro', async () => {
    mocks.startPlan.mockResolvedValue('https://checkout.test/c');

    const { response, body } = await call('subscribe');

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, url: 'https://checkout.test/c' });
    expect(mocks.startPlan).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ orgId: 'org-1', customerId: 'cus_1', plan: MIDDLE }));
  });

  it('is not found while Feega models are switched off', async () => {
    mocks.offered = false;

    expect((await call('subscribe')).response.status).toBe(404);
    expect(mocks.startPlan).not.toHaveBeenCalled();
  });

  it('refuses a member who is not the owner', async () => {
    mocks.mayBill.mockResolvedValue(false);

    expect((await call('subscribe')).response.status).toBe(403);
    expect(mocks.startPlan).not.toHaveBeenCalled();
  });

  it('refuses a plan that does not exist', async () => {
    expect((await call('subscribe', { plan: 'credits_7' })).response.status).toBe(400);
  });

  it('says why a plan cannot be bought', async () => {
    mocks.startPlan.mockRejectedValue(new PlanRefused(PlanRefusal.AlreadySubscribed));

    const { response, body } = await call('subscribe');

    expect(response.status).toBe(409);
    expect(body).toEqual({ error: 'already_subscribed' });
  });
});

describe('POST /api/v1/org/billing/credits-plan/change', () => {
  it('answers what the change did', async () => {
    mocks.changePlan.mockResolvedValue({ outcome: PlanOutcome.Upgraded, credits: 3000 });

    const { response, body } = await call('change');

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, outcome: 'upgraded', credits: 3000 });
  });

  it('is not found while Feega models are switched off', async () => {
    mocks.offered = false;

    expect((await call('change')).response.status).toBe(404);
  });

  it('answers 402 when the card is refused on an upgrade', async () => {
    mocks.changePlan.mockRejectedValue(Object.assign(new Error('declined'), { type: 'StripeCardError' }));

    expect((await call('change')).response.status).toBe(402);
  });

  it('answers a bad gateway when Stripe is down', async () => {
    mocks.changePlan.mockRejectedValue(new Error('network'));

    expect((await call('change')).response.status).toBe(502);
  });
});

describe('POST /api/v1/org/billing/credits-plan/cancel and resume', () => {
  it('cancels even when Feega models were switched off since the purchase', async () => {
    mocks.offered = false;
    mocks.cancelPlan.mockResolvedValue(undefined);

    const { response } = await call('cancel', {});

    expect(response.status).toBe(200);
    expect(mocks.cancelPlan).toHaveBeenCalledWith(expect.anything(), 'org-1');
  });

  it('resumes what was going to end', async () => {
    mocks.resumePlan.mockResolvedValue(undefined);

    expect((await call('resume', {})).response.status).toBe(200);
    expect(mocks.resumePlan).toHaveBeenCalledWith(expect.anything(), 'org-1');
  });

  it('is not found for a step that does not exist', async () => {
    expect((await call('refund', {})).response.status).toBe(404);
  });
});
