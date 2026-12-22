import { describe, expect, it } from 'vitest';
import { StripeStatus, type SubscriptionFacts } from './entitlements';
import { Channel, entitlementOfSources, PaidSource, sellingBlockedBy } from './paid-source';
import { SubscriptionState } from '$lib/subscription';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const DAY = 86_400_000;

const facts = (over: Partial<SubscriptionFacts> = {}): SubscriptionFacts => ({
  status: StripeStatus.Active,
  editors: 3,
  trialEndsAt: null,
  endsAt: null,
  periodEndsAt: new Date(NOW + 20 * DAY).toISOString(),
  paymentFailedAt: null,
  ...over
});

const lapsed = facts({ status: StripeStatus.Canceled });

const sources = (web: SubscriptionFacts | null, store: SubscriptionFacts | null) => ({ [PaidSource.Web]: web, [PaidSource.Store]: store });

const resolve = (web: SubscriptionFacts | null, store: SubscriptionFacts | null) => entitlementOfSources({ sources: sources(web, store), freeWindowOpen: false, nowMs: NOW });

describe('entitlementOfSources', () => {
  it('an org with no subscription anywhere is free', () => {
    expect(resolve(null, null)).toMatchObject({ source: null, paidFeatures: false, state: SubscriptionState.Free });
  });

  it('a paid web subscription grants pro', () => {
    expect(resolve(facts(), null)).toMatchObject({ source: PaidSource.Web, paidFeatures: true });
  });

  it('a paid store subscription grants pro', () => {
    expect(resolve(null, facts({ editors: 1 }))).toMatchObject({ source: PaidSource.Store, paidFeatures: true, editorsAllowed: 1 });
  });

  it('a lapsed web subscription does not hide a paid store one', () => {
    expect(resolve(lapsed, facts())).toMatchObject({ source: PaidSource.Store, paidFeatures: true });
  });

  it('when both are paid the web subscription is the one reported', () => {
    expect(resolve(facts(), facts())).toMatchObject({ source: PaidSource.Web });
  });

  it('with both lapsed, the web state is still reported so the dashboard can say why', () => {
    const storeLapsed = facts({ status: StripeStatus.PastDue, paymentFailedAt: new Date(NOW - 30 * DAY).toISOString() });

    expect(resolve(lapsed, storeLapsed)).toMatchObject({ source: null, paidFeatures: false, state: SubscriptionState.Canceled });
  });
});

describe('sellingBlockedBy', () => {
  it('the store paywall is blocked by an active web subscription', () => {
    expect(sellingBlockedBy(Channel.Store, sources(facts(), null), NOW)).toBe(PaidSource.Web);
  });

  it('the web checkout is blocked by an active store subscription', () => {
    expect(sellingBlockedBy(Channel.Web, sources(null, facts()), NOW)).toBe(PaidSource.Store);
  });

  it('a channel is not blocked by its own subscription: it manages it', () => {
    expect(sellingBlockedBy(Channel.Store, sources(null, facts()), NOW)).toBeNull();
    expect(sellingBlockedBy(Channel.Web, sources(facts(), null), NOW)).toBeNull();
  });

  it('a lapsed subscription on the other channel does not block', () => {
    expect(sellingBlockedBy(Channel.Store, sources(lapsed, null), NOW)).toBeNull();
  });
});
