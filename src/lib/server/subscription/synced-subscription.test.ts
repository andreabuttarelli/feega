import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: { STRIPE_PRICE_CLOUD_MONTHLY: 'price_m', STRIPE_PRICE_CLOUD_ANNUAL: 'price_a' } }));

import { CloudInterval } from '$lib/cloud-pricing';
import { Currency } from '../../../../packages/pricing/src/currency';
import { SubscriptionState } from '$lib/subscription';
import { entitlementsOf } from './entitlements';
import { factsOf, readSubscription, seatSubscriptionOf, subscriptionView, type SubscriptionRow } from './synced-subscription';

const NOW = Date.parse('2026-12-19T12:00:00Z');

const row = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  org_id: 'org-1',
  id: 'sub_1',
  customer_id: 'cus_1',
  status: 'trialing',
  item_id: 'si_1',
  price_id: 'price_m',
  price_lookup_key: null,
  currency: 'eur',
  billing_interval: 'month',
  item_quantity: 12,
  editors: 12,
  trial_end: '2026-12-24T12:00:00+00:00',
  cancel_at: null,
  cancel_at_period_end: false,
  period_end: '2026-12-24T12:00:00+00:00',
  payment_failed_at: null,
  schedule_id: null,
  pending_price_id: null,
  synced_at: '2026-12-19T11:59:00+00:00',
  ...over
});

describe('subscriptionView', () => {
  it('maps a synced row to the subscription the page shows', () => {
    expect(subscriptionView(row())).toMatchObject({
      id: 'sub_1',
      customerId: 'cus_1',
      itemId: 'si_1',
      priceId: 'price_m',
      quantity: 12,
      currency: Currency.Eur,
      interval: CloudInterval.Monthly,
      pendingInterval: null,
      scheduleId: null,
      facts: { status: 'trialing', editors: 12, trialEndsAt: '2026-12-24T12:00:00.000Z', periodEndsAt: '2026-12-24T12:00:00.000Z', endsAt: null }
    });
  });

  it('a switch scheduled to annual shows as pending', () => {
    const view = subscriptionView(row({ schedule_id: 'sub_sched_1', pending_price_id: 'price_a' }));

    expect(view.pendingInterval).toBe(CloudInterval.Annual);
    expect(view.scheduleId).toBe('sub_sched_1');
  });

  it('cancel at period end ends the plan on the period end', () => {
    const view = subscriptionView(row({ status: 'active', cancel_at_period_end: true }));

    expect(view.facts.endsAt).toBe('2026-12-24T12:00:00.000Z');
  });
});

describe('entitlements from a synced row', () => {
  it('a trial five days out is a trial with five days left', () => {
    const entitlements = entitlementsOf({ facts: factsOf(row()), freeWindowOpen: false, nowMs: NOW });

    expect(entitlements).toMatchObject({ state: SubscriptionState.Trial, trialDaysLeft: 5, paidFeatures: true, editorsAllowed: 12 });
  });

  it('a failed payment keeps paid features for the grace week, then locks', () => {
    const facts = factsOf(row({ status: 'past_due', payment_failed_at: '2026-12-15T12:00:00+00:00' }));

    expect(entitlementsOf({ facts, freeWindowOpen: false, nowMs: NOW })).toMatchObject({ state: SubscriptionState.PastDue, paidFeatures: true });
    expect(entitlementsOf({ facts, freeWindowOpen: false, nowMs: NOW + 5 * 86_400_000 })).toMatchObject({ state: SubscriptionState.Locked, paidFeatures: false });
  });
});

describe('seatSubscriptionOf', () => {
  it('reads a per-editor cloud subscription from its row', () => {
    expect(seatSubscriptionOf(row({ status: 'active', item_quantity: 3 }), NOW)).toEqual({
      itemId: 'si_1',
      currency: Currency.Eur,
      quantity: 3,
      perEditor: true,
      status: 'active',
      paid: true,
      endsAt: null,
      periodEnd: '2026-12-24T12:00:00.000Z',
      interval: CloudInterval.Monthly
    });
  });

  it('a price outside the cloud ladder is legacy, not per editor', () => {
    expect(seatSubscriptionOf(row({ price_id: 'price_old' }), NOW).perEditor).toBe(false);
  });

  it('an unpaid subscription does not count as paid', () => {
    expect(seatSubscriptionOf(row({ status: 'unpaid' }), NOW).paid).toBe(false);
  });
});

describe('readSubscription', () => {
  it('reads the org row through the store and calls nothing else', async () => {
    const ofOrg = vi.fn().mockResolvedValue(row());

    const view = await readSubscription({ ofOrg }, 'org-1');

    expect(ofOrg).toHaveBeenCalledWith('org-1');
    expect(view?.id).toBe('sub_1');
  });

  it('an org without a synced subscription has none', async () => {
    expect(await readSubscription({ ofOrg: async () => null }, 'org-1')).toBeNull();
  });
});
