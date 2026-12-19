import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, on, startFakeStripe, type FakeStripe } from '$lib/server/subscription/testing/fake-stripe';

const mocks = vi.hoisted(() => ({
  env: { STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } as Record<string, string>,
  mayBill: vi.fn(),
  orgBillingById: vi.fn(),
  row: null as unknown
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn(), checkApiKeyWriteAccess: vi.fn(() => undefined) }));
vi.mock('$lib/server/org-billing', () => ({ mayBill: mocks.mayBill, orgBillingById: mocks.orgBillingById }));
vi.mock('$lib/server/subscription/store', () => ({ subscriptionStore: () => ({ ofOrg: async () => mocks.row }) }));
vi.mock('$lib/server/supabase-admin', () => ({ createAdminClient: () => ({}) }));

import { POST } from './+server';
import { openOrg } from '$lib/server/cli-auth';
import { syncedRow } from '$lib/server/subscription/testing/synced-row';

const PERIOD_END = 1_800_000_000;
const SUBSCRIPTION = 'sub_1';

let fake: FakeStripe;

const PERIOD_END_ISO = new Date(PERIOD_END * 1000).toISOString();

const row = (over: Partial<ReturnType<typeof syncedRow>> = {}) => syncedRow({ item_quantity: 3, editors: 3, period_end: PERIOD_END_ISO, ...over });

const preview = (totalCents: number, subtotalCents = totalCents) => ({ object: 'invoice', total: totalCents, subtotal: subtotalCents, total_excluding_tax: subtotalCents, currency: 'eur', lines: { data: [] } });

const call = (step: string, body: unknown) =>
  (POST as (event: unknown) => Promise<Response>)({
    request: new Request(`https://feega.test/api/v1/org/billing/subscription/${step}`, { method: 'POST', body: JSON.stringify(body) }),
    params: { step }
  }).then(async (res) => ({ res, body: await res.json() }));

beforeAll(async () => {
  fake = await startFakeStripe();
  mocks.env.STRIPE_API_URL = fake.url;
});

afterAll(() => fake.close());

beforeEach(() => {
  fake.requests.length = 0;
  fake.routes.clear();
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: {}, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
  mocks.mayBill.mockResolvedValue(true);
  mocks.orgBillingById.mockResolvedValue({ orgId: 'org-1', orgName: 'Acme', customerId: 'cus_1', subscriptionId: SUBSCRIPTION });
  mocks.row = row();
  on(fake, 'POST', '/v1/invoices/create_preview', ({ form }: { form: URLSearchParams }) => (form.get('subscription_details[items][0][price]') === 'price_a' ? preview(28800) : preview(3000)));
});

describe('POST /api/v1/org/billing/subscription/preview', () => {
  it('shows what the next invoice goes from and to when switching to annual', async () => {
    const { res, body } = await call('preview', { change: 'interval', interval: 'annual' });

    expect(res.status).toBe(200);
    expect(body.preview).toEqual({ from: 30, to: 288, currency: 'eur', effectiveAt: new Date(PERIOD_END * 1000).toISOString() });
  });

  it('reads the current invoice from the Stripe invoice preview of this subscription', async () => {
    await call('preview', { change: 'interval', interval: 'annual' });

    const [request] = callsTo(fake, 'POST', '/v1/invoices/create_preview');
    expect(request.form.get('customer')).toBe('cus_1');
    expect(request.form.get('subscription')).toBe(SUBSCRIPTION);
  });

  it('cancel goes to nothing', async () => {
    const { body } = await call('preview', { change: 'cancel' });

    expect(body.preview).toMatchObject({ from: 30, to: 0 });
  });

  it('resume previews the invoice as if the cancellation was undone', async () => {
    on(fake, 'POST', '/v1/invoices/create_preview', preview(3000));

    const { body } = await call('preview', { change: 'resume' });

    expect(body.preview).toMatchObject({ from: 0, to: 30 });
    expect(callsTo(fake, 'POST', '/v1/invoices/create_preview')[0].form.get('subscription_details[cancel_at_period_end]')).toBe('false');
  });

  it('never writes to the subscription', async () => {
    await call('preview', { change: 'cancel' });

    expect(callsTo(fake, 'POST', `/v1/subscriptions/${SUBSCRIPTION}`)).toEqual([]);
  });
});

describe('POST /api/v1/org/billing/subscription/apply', () => {
  it('cancels at the end of the period, not now', async () => {
    on(fake, 'POST', `/v1/subscriptions/${SUBSCRIPTION}`, { id: SUBSCRIPTION, object: 'subscription', cancel_at: PERIOD_END });

    const { res } = await call('apply', { change: 'cancel' });

    expect(res.status).toBe(200);
    expect(callsTo(fake, 'POST', `/v1/subscriptions/${SUBSCRIPTION}`)[0].form.get('cancel_at_period_end')).toBe('true');
  });

  it('resumes a subscription that was set to end', async () => {
    on(fake, 'POST', `/v1/subscriptions/${SUBSCRIPTION}`, { id: SUBSCRIPTION, object: 'subscription' });

    const { res } = await call('apply', { change: 'resume' });

    expect(res.status).toBe(200);
    expect(callsTo(fake, 'POST', `/v1/subscriptions/${SUBSCRIPTION}`)[0].form.get('cancel_at_period_end')).toBe('false');
  });

  it('switches to annual at renewal through a schedule, keeping the editors', async () => {
    on(fake, 'POST', '/v1/subscription_schedules', { id: 'sched_1', object: 'subscription_schedule', phases: [{ start_date: PERIOD_END - 100, end_date: PERIOD_END }] });
    on(fake, 'POST', '/v1/subscription_schedules/sched_1', { id: 'sched_1', object: 'subscription_schedule' });

    const { res } = await call('apply', { change: 'interval', interval: 'annual' });

    const [update] = callsTo(fake, 'POST', '/v1/subscription_schedules/sched_1');
    expect(res.status).toBe(200);
    expect(callsTo(fake, 'POST', '/v1/subscription_schedules')[0].form.get('from_subscription')).toBe(SUBSCRIPTION);
    expect(update.form.get('phases[0][items][0][price]')).toBe('price_m');
    expect(update.form.get('phases[0][end_date]')).toBe(String(PERIOD_END));
    expect(update.form.get('phases[1][items][0][price]')).toBe('price_a');
    expect(update.form.get('phases[1][items][0][quantity]')).toBe('3');
    expect(update.form.get('phases[1][duration][interval]')).toBe('year');
  });

  it('asking for the interval already billed releases a pending switch', async () => {
    mocks.row = row({ schedule_id: 'sched_1', pending_price_id: 'price_a' });
    on(fake, 'POST', '/v1/subscription_schedules/sched_1/release', { id: 'sched_1', object: 'subscription_schedule' });

    const { res } = await call('apply', { change: 'interval', interval: 'monthly' });

    expect(res.status).toBe(200);
    expect(callsTo(fake, 'POST', '/v1/subscription_schedules/sched_1/release')).toHaveLength(1);
  });
});

describe('the interval preview prices the editors by band', () => {
  it('12 editors go from 143 a month to 20% less over a year', async () => {
    mocks.row = row({ item_quantity: 12, editors: 12 });
    on(fake, 'POST', '/v1/invoices/create_preview', ({ form }: { form: URLSearchParams }) => (form.get('subscription_details[items][0][price]') === 'price_a' ? preview(151680) : preview(15800)));

    const { body } = await call('preview', { change: 'interval', interval: 'annual' });

    expect(body.preview).toMatchObject({ from: 158, to: 1516.8 });
  });

  it('a solo editor pays nothing either way', async () => {
    mocks.row = row({ item_quantity: 1, editors: 1 });
    on(fake, 'POST', '/v1/invoices/create_preview', preview(0));

    const { body } = await call('preview', { change: 'interval', interval: 'annual' });

    expect(body.preview).toMatchObject({ from: 0, to: 0 });
  });
});

describe('tax on the preview', () => {
  it('prices the annual side for the same editors, leaving tax to Managed Payments', async () => {
    await call('preview', { change: 'interval', interval: 'annual' });

    const annual = callsTo(fake, 'POST', '/v1/invoices/create_preview').find((request) => !request.form.get('subscription'));
    expect(annual?.form.has('automatic_tax[enabled]')).toBe(false);
    expect(annual?.form.get('subscription_details[items][0][quantity]')).toBe('3');
    expect(annual?.form.get('customer')).toBe('cus_1');
  });

  it('what the customer pays includes the tax', async () => {
    on(fake, 'POST', '/v1/invoices/create_preview', preview(3660, 3000));

    const { body } = await call('preview', { change: 'cancel' });

    expect(body.preview).toMatchObject({ from: 36.6, to: 0 });
  });
});

describe('refusals', () => {
  it('a member who cannot bill is turned away before Stripe is asked anything', async () => {
    mocks.mayBill.mockResolvedValue(false);

    const { res, body } = await call('apply', { change: 'cancel' });

    expect(res.status).toBe(403);
    expect(body.error).toBe('not_org_owner');
    expect(fake.requests).toEqual([]);
  });

  it('an org with no subscription has nothing to change', async () => {
    mocks.orgBillingById.mockResolvedValue({ orgId: 'org-1', orgName: 'Acme', customerId: null, subscriptionId: null });
    mocks.row = null;

    const { res, body } = await call('apply', { change: 'cancel' });

    expect(res.status).toBe(409);
    expect(body.error).toBe('no_subscription');
  });

  it('an unknown change is a bad request', async () => {
    expect((await call('apply', { change: 'delete_everything' })).res.status).toBe(400);
  });

  it('an unknown step does not exist', async () => {
    expect((await call('refund', { change: 'cancel' })).res.status).toBe(404);
  });

  it('a Stripe failure says so and does not leak its message', async () => {
    const { res, body } = await call('apply', { change: 'cancel' });

    expect(res.status).toBe(502);
    expect(body).toEqual({ error: 'stripe_unavailable' });
  });
});
