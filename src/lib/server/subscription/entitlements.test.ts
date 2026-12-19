import { describe, expect, it } from 'vitest';
import { entitlementsOf, FREE_EDITORS, grantsPaid, PAST_DUE_GRACE_DAYS, SubscriptionState, StripeStatus, type SubscriptionFacts } from './entitlements';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(NOW + offsetDays * DAY).toISOString();

const facts = (over: Partial<SubscriptionFacts> = {}): SubscriptionFacts => ({
  status: StripeStatus.Active,
  editors: 4,
  trialEndsAt: null,
  endsAt: null,
  periodEndsAt: iso(20),
  paymentFailedAt: null,
  ...over
});

const entitlements = (f: SubscriptionFacts | null, freeWindowOpen = false) => entitlementsOf({ facts: f, freeWindowOpen, nowMs: NOW });

describe('entitlementsOf', () => {
  it('an org without a subscription gets the free editor only', () => {
    expect(entitlements(null)).toMatchObject({ state: SubscriptionState.Free, paidFeatures: false, editorsAllowed: FREE_EDITORS });
  });

  it('the free cloud window opens paid features to an org without a subscription', () => {
    expect(entitlements(null, true)).toMatchObject({ paidFeatures: true, editorsAllowed: Infinity });
  });

  it('counts trial days left, rounding up', () => {
    const result = entitlements(facts({ status: StripeStatus.Trialing, trialEndsAt: iso(2.2) }));

    expect(result).toMatchObject({ state: SubscriptionState.Trial, paidFeatures: true, trialDaysLeft: 3 });
  });

  it('an active subscription allows as many editors as it bills', () => {
    expect(entitlements(facts({ editors: 7 }))).toMatchObject({ state: SubscriptionState.Active, editorsAllowed: 7, trialDaysLeft: null });
  });

  it('keeps paid features inside the grace window after a failed payment', () => {
    const result = entitlements(facts({ status: StripeStatus.PastDue, paymentFailedAt: iso(-2) }));

    expect(result).toMatchObject({ state: SubscriptionState.PastDue, paidFeatures: true, graceEndsAt: iso(PAST_DUE_GRACE_DAYS - 2) });
  });

  it('locks paid features once the grace window ends', () => {
    const result = entitlements(facts({ status: StripeStatus.PastDue, paymentFailedAt: iso(-PAST_DUE_GRACE_DAYS - 1) }));

    expect(result).toMatchObject({ state: SubscriptionState.Locked, paidFeatures: false, editorsAllowed: FREE_EDITORS });
  });

  it('locks an unpaid subscription at once', () => {
    expect(entitlements(facts({ status: StripeStatus.Unpaid }))).toMatchObject({ state: SubscriptionState.Locked, paidFeatures: false });
  });

  it('a canceled subscription keeps the date it ended', () => {
    const result = entitlements(facts({ status: StripeStatus.Canceled, endsAt: iso(-1) }));

    expect(result).toMatchObject({ state: SubscriptionState.Canceled, paidFeatures: false, endsAt: iso(-1) });
  });

  it('cancel at period end stays paid until the period ends', () => {
    expect(entitlements(facts({ endsAt: iso(10) }))).toMatchObject({ state: SubscriptionState.Active, paidFeatures: true, endsAt: iso(10) });
  });

  it('an unknown status locks instead of granting', () => {
    expect(grantsPaid(facts({ status: 'something_new' }), NOW)).toBe(false);
  });
});
