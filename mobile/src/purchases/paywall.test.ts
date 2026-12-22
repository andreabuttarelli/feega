import { describe, expect, it } from 'vitest';
import { ManagedOn, type CreditPlan } from './credit-plan';
import { PurchaseMode } from './mode';
import { PaywallView, paywallViewOf, showsEntry } from './paywall';

const none: CreditPlan = { orgId: 'o1', canBuy: true, managedOn: null };

const view = (plan: CreditPlan | null, mode: PurchaseMode = PurchaseMode.Store, offered: number | null = 3) => paywallViewOf({ plan, mode, offered });

describe('paywallViewOf', () => {
  it('waits for the server before saying anything', () => {
    expect(view(null)).toBe(PaywallView.Loading);
  });

  it('sells to a team with no plan that may buy', () => {
    expect(view(none)).toBe(PaywallView.Sell);
  });

  it('says managed on the web when the team has a web plan, even with no products', () => {
    expect(view({ ...none, managedOn: ManagedOn.Web })).toBe(PaywallView.ManagedOnWeb);
    expect(view({ ...none, managedOn: ManagedOn.Web }, PurchaseMode.Unavailable, 0)).toBe(PaywallView.ManagedOnWeb);
  });

  it('shows the plan bought in the app as the current plan', () => {
    expect(view({ ...none, managedOn: ManagedOn.Store })).toBe(PaywallView.ManagedInStore);
  });

  it('asks a member who may not bill to ask the owner', () => {
    expect(view({ ...none, canBuy: false })).toBe(PaywallView.OwnerOnly);
  });

  it('shows nothing where there is no store or no product on offer', () => {
    expect(view(none, PurchaseMode.Unavailable, null)).toBe(PaywallView.Hidden);
    expect(view(none, PurchaseMode.Store, 0)).toBe(PaywallView.Hidden);
  });

  it('waits while the products load', () => {
    expect(view(none, PurchaseMode.Store, null)).toBe(PaywallView.Loading);
  });
});

describe('showsEntry', () => {
  it('shows the purchase entry only to sell or to manage', () => {
    expect([PaywallView.Sell, PaywallView.ManagedInStore].every(showsEntry)).toBe(true);
    expect([PaywallView.Hidden, PaywallView.Loading, PaywallView.ManagedOnWeb, PaywallView.OwnerOnly].some(showsEntry)).toBe(false);
  });
});
