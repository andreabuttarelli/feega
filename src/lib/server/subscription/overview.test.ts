import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { callsTo, on, startFakeStripe, type FakeStripe } from './testing/fake-stripe';

const mocks = vi.hoisted(() => ({ env: { STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } as Record<string, string> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/supabase-admin', () => ({ createAdminClient: () => ({}) }));

import { overviewOf } from './manage';
import { SubscriptionState } from '$lib/subscription';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const DAY_SECONDS = 86_400;
const secondsFromNow = (days: number) => Math.floor(NOW / 1000) + days * DAY_SECONDS;

const SUBSCRIBED = { id: 'sub_1', customerId: 'cus_1' };

let fake: FakeStripe;

const members = (count: number) => Array.from({ length: count }, (_, i) => ({ user_id: `u${i}`, role: i === 0 ? 'owner' : 'developer', profiles: { email: `e${i}@x.dev`, name: null } }));

const db = (count: number) => {
  const chain = { select: () => chain, eq: () => chain, in: async () => ({ data: members(count), error: null }) };

  return { from: () => chain } as never;
};

const subscription = (editors: number, over: Record<string, unknown> = {}) => ({
  id: 'sub_1',
  object: 'subscription',
  customer: 'cus_1',
  status: 'trialing',
  cancel_at: null,
  cancel_at_period_end: false,
  trial_end: secondsFromNow(5),
  schedule: null,
  latest_invoice: null,
  items: { data: [{ id: 'si_1', quantity: editors, current_period_end: secondsFromNow(5), price: { id: 'price_m', currency: 'eur', recurring: { interval: 'month' } } }] },
  ...over
});

beforeAll(async () => {
  fake = await startFakeStripe();
  mocks.env.STRIPE_API_URL = fake.url;
});

afterAll(() => fake.close());

beforeEach(() => {
  fake.requests.length = 0;
  on(fake, 'POST', '/v1/invoices/create_preview', { object: 'invoice', total: 19276, subtotal: 15800, total_excluding_tax: 15800, currency: 'eur', lines: { data: [] } });
});

describe('overviewOf', () => {
  it('12 editors on a trial: five days left, 158 plus 22% tax next, one line per band', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', () => subscription(12));

    const overview = await overviewOf(db(12), 'org-1', SUBSCRIBED, NOW);

    expect(overview.entitlements).toMatchObject({ state: SubscriptionState.Trial, trialDaysLeft: 5, paidFeatures: true });
    expect(overview.invoice).toMatchObject({ subtotal: 158, tax: 34.76, total: 192.76, currency: 'eur' });
    expect(overview.bands.map((line) => line.subtotal)).toEqual([45, 91, 22]);
    expect(overview.editorsBilled).toBe(12);
    expect(overview.editors).toHaveLength(12);
  });

  it('a pending switch to annual is reported with the schedule that holds it', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', () =>
      subscription(3, { status: 'active', schedule: { id: 'sched_1', object: 'subscription_schedule', phases: [{ start_date: 1, items: [{ price: 'price_m' }] }, { start_date: secondsFromNow(5), items: [{ price: 'price_a' }] }] } })
    );

    const overview = await overviewOf(db(3), 'org-1', SUBSCRIBED, NOW);

    expect(overview.pendingInterval).toBe('annual');
  });

  it('an org without a subscription has the free entitlements and no invoice', async () => {
    const overview = await overviewOf(db(1), 'org-1', null, NOW);

    expect(overview.entitlements.state).toBe(SubscriptionState.Free);
    expect(overview.invoice).toBeNull();
    expect(fake.requests).toEqual([]);
  });

  it('a failed payment past the grace window reads as locked', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', () =>
      subscription(3, { status: 'past_due', trial_end: null, latest_invoice: { object: 'invoice', created: secondsFromNow(-10), status_transitions: { finalized_at: secondsFromNow(-10) } } })
    );

    const overview = await overviewOf(db(3), 'org-1', SUBSCRIBED, NOW);

    expect(overview.entitlements).toMatchObject({ state: SubscriptionState.Locked, paidFeatures: false });
  });

  it('asks Stripe for the next invoice while it reads the subscription, not after', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', async () => {
      await vi.waitFor(() => expect(callsTo(fake, 'POST', '/v1/invoices/create_preview')).toHaveLength(1));
      return subscription(3);
    });

    const overview = await overviewOf(db(3), 'org-1', SUBSCRIBED, NOW);

    expect(overview.invoice).toMatchObject({ currency: 'eur' });
    expect(callsTo(fake, 'POST', '/v1/invoices/create_preview')[0].form.get('customer')).toBe('cus_1');
  });

  it('finds the customer on the subscription when the org row has none', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', () => subscription(3));

    const overview = await overviewOf(db(3), 'org-1', { id: 'sub_1', customerId: null }, NOW);

    expect(overview.invoice).toMatchObject({ currency: 'eur' });
    expect(callsTo(fake, 'POST', '/v1/invoices/create_preview')[0].form.get('customer')).toBe('cus_1');
  });

  it('keeps the overview when the next invoice cannot be read', async () => {
    on(fake, 'GET', '/v1/subscriptions/sub_1', () => subscription(3));
    fake.routes.delete('POST /v1/invoices/create_preview');

    const overview = await overviewOf(db(3), 'org-1', SUBSCRIBED, NOW);

    expect(overview.invoice).toBeNull();
    expect(overview.editorsBilled).toBe(3);
  });
});
