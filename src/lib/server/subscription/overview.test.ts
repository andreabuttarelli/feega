import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { on, startFakeStripe, type FakeStripe } from './testing/fake-stripe';

const mocks = vi.hoisted(() => ({ env: { STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } as Record<string, string> }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/supabase-admin', () => ({ createAdminClient: () => ({}) }));

import { overviewOf, previewChange, SubscriptionChange } from './manage';
import { SubscriptionState } from '$lib/subscription';
import type { SubscriptionRow } from './synced-subscription';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const DAY_MS = 86_400_000;
const isoFromNow = (days: number) => new Date(NOW + days * DAY_MS).toISOString();

let fake: FakeStripe;

const members = (count: number) => Array.from({ length: count }, (_, i) => ({ user_id: `u${i}`, role: i === 0 ? 'owner' : 'developer', profiles: { email: `e${i}@x.dev`, name: null } }));

const row = (editors: number, over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  org_id: 'org-1',
  id: 'sub_1',
  customer_id: 'cus_1',
  status: 'trialing',
  item_id: 'si_1',
  price_id: 'price_m',
  price_lookup_key: null,
  currency: 'eur',
  billing_interval: 'month',
  item_quantity: editors,
  editors,
  trial_end: isoFromNow(5),
  cancel_at: null,
  cancel_at_period_end: false,
  period_end: isoFromNow(5),
  payment_failed_at: null,
  schedule_id: null,
  pending_price_id: null,
  synced_at: isoFromNow(0),
  ...over
});

const db = (count: number, subscription: SubscriptionRow | null) =>
  ({
    from: (table: string) => {
      if (table === 'billing_subscriptions') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: subscription, error: null }) }) }) };
      }
      const chain = { select: () => chain, eq: () => chain, in: async () => ({ data: members(count), error: null }) };

      return chain;
    }
  }) as never;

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
  it('12 editors on a trial: five days left, one line per band, and no call to Stripe', async () => {
    const overview = await overviewOf(db(12, row(12)), 'org-1', NOW);

    expect(overview.entitlements).toMatchObject({ state: SubscriptionState.Trial, trialDaysLeft: 5, paidFeatures: true });
    expect(overview.bands.map((line) => line.subtotal)).toEqual([45, 91, 22]);
    expect(overview.editorsBilled).toBe(12);
    expect(overview.editors).toHaveLength(12);
    expect(fake.requests).toEqual([]);
  });

  it('a pending switch to annual is reported', async () => {
    const overview = await overviewOf(db(3, row(3, { status: 'active', schedule_id: 'sched_1', pending_price_id: 'price_a' })), 'org-1', NOW);

    expect(overview.pendingInterval).toBe('annual');
    expect(fake.requests).toEqual([]);
  });

  it('an org without a synced subscription has the free entitlements', async () => {
    const overview = await overviewOf(db(1, null), 'org-1', NOW);

    expect(overview.entitlements.state).toBe(SubscriptionState.Free);
    expect(fake.requests).toEqual([]);
  });

  it('a failed payment past the grace window reads as locked', async () => {
    const overview = await overviewOf(db(3, row(3, { status: 'past_due', trial_end: null, payment_failed_at: isoFromNow(-10) })), 'org-1', NOW);

    expect(overview.entitlements).toMatchObject({ state: SubscriptionState.Locked, paidFeatures: false });
  });
});

describe('previewChange', () => {
  it('asks Stripe for the upcoming invoice only when a change is previewed', async () => {
    const billing = { orgId: 'org-1', orgName: 'Org', customerId: 'cus_1', subscriptionId: 'sub_1' };

    const preview = await previewChange(db(3, row(3, { status: 'active' })), billing, { change: SubscriptionChange.Cancel });

    expect(preview).toMatchObject({ from: 192.76, to: 0, currency: 'eur' });
    expect(fake.requests.map((request) => request.path)).toEqual(['/v1/invoices/create_preview']);
    expect(fake.requests[0].form.get('customer')).toBe('cus_1');
  });
});
