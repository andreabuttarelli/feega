import { describe, expect, it } from 'vitest';
import type { Entitlement } from './entitlement';
import { PurchaseMode } from './mode';
import { needsPaywall, PaywallView, paywallViewOf } from './paywall';

const free: Entitlement = { orgId: 'o1', pro: false, source: null, canBuy: true };

const view = (entitlement: Entitlement | null, mode: PurchaseMode = PurchaseMode.Store) => paywallViewOf({ entitlement, mode });

describe('paywallViewOf', () => {
  it('waits for the server before saying anything', () => {
    expect(view(null)).toBe(PaywallView.Loading);
  });

  it('sells to a free org that may buy', () => {
    expect(view(free)).toBe(PaywallView.Sell);
  });

  it('sells in preview mode too', () => {
    expect(view(free, PurchaseMode.Preview)).toBe(PaywallView.Sell);
  });

  it('says managed on web when the org pays through Stripe, and never sells', () => {
    expect(view({ ...free, pro: true, source: 'web' })).toBe(PaywallView.ManagedOnWeb);
  });

  it('says managed on web even where purchases are unavailable', () => {
    expect(view({ ...free, pro: true, source: 'web' }, PurchaseMode.Unavailable)).toBe(PaywallView.ManagedOnWeb);
  });

  it('shows the store subscription as the current plan', () => {
    expect(view({ ...free, pro: true, source: 'store' })).toBe(PaywallView.ManagedInStore);
  });

  it('asks a member who may not bill to ask the owner', () => {
    expect(view({ ...free, canBuy: false })).toBe(PaywallView.OwnerOnly);
  });

  it('points to the web where purchases are unavailable', () => {
    expect(view(free, PurchaseMode.Unavailable)).toBe(PaywallView.Unavailable);
  });
});

describe('needsPaywall', () => {
  it('opens for a free org', () => {
    expect(needsPaywall(free)).toBe(true);
  });

  it('opens while the entitlement is unknown, so a gate never lets a free org through', () => {
    expect(needsPaywall(null)).toBe(true);
  });

  it('stays closed for a pro org', () => {
    expect(needsPaywall({ ...free, pro: true, source: 'web' })).toBe(false);
  });
});
