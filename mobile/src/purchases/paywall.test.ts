import { describe, expect, it } from 'vitest';
import { ManagedOn, PlanFetch, type CreditPlan } from './credit-plan';
import { PurchaseMode } from './mode';
import { PaywallView, paywallViewOf, showsEntry } from './paywall';

const none: CreditPlan = { orgId: 'o1', canBuy: true, managedOn: null };

const view = (plan: CreditPlan | null, mode: PurchaseMode = PurchaseMode.Store, offered: number | null = 3, gaveUp = false) => paywallViewOf({ plan, mode, offered, signedIn: true, gaveUp, planProblem: null });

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

  it('never stays loading once it gave up, signed in or not', () => {
    expect(view(null, PurchaseMode.Store, null, true)).toBe(PaywallView.Hidden);
    expect(view(none, PurchaseMode.Store, null, true)).toBe(PaywallView.Hidden);
    expect(paywallViewOf({ plan: null, mode: PurchaseMode.Store, offered: null, signedIn: false, gaveUp: true, planProblem: null })).toBe(PaywallView.Hidden);
  });

  it('says Cloud is not open yet when the plan route is missing', () => {
    expect(paywallViewOf({ plan: null, mode: PurchaseMode.Store, offered: 3, signedIn: true, gaveUp: false, planProblem: PlanFetch.Missing })).toBe(PaywallView.NotOpen);
  });

  it('says it cannot reach Feega when the plan request failed', () => {
    expect(paywallViewOf({ plan: null, mode: PurchaseMode.Store, offered: 3, signedIn: true, gaveUp: false, planProblem: PlanFetch.Failed })).toBe(PaywallView.Unreachable);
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

describe('plans before sign in', () => {
  const guest = (mode: PurchaseMode, offered: number | null) => paywallViewOf({ plan: null, mode, offered, signedIn: false, gaveUp: false, planProblem: null });

  it('shows the products with a way to sign in, as in the demo', () => {
    expect(guest(PurchaseMode.Store, 3)).toBe(PaywallView.SignInToBuy);
    expect(showsEntry(PaywallView.SignInToBuy)).toBe(true);
  });

  it('shows nothing when the store has no product', () => {
    expect(guest(PurchaseMode.Store, 0)).toBe(PaywallView.Hidden);
    expect(guest(PurchaseMode.Unavailable, null)).toBe(PaywallView.Hidden);
  });

  it('waits while the products load', () => {
    expect(guest(PurchaseMode.Store, null)).toBe(PaywallView.Loading);
  });
});

describe('a plan that arrives after a failure', () => {
  it('sells and forgets the earlier problem', () => {
    expect(paywallViewOf({ plan: none, mode: PurchaseMode.Store, offered: 3, signedIn: true, gaveUp: false, planProblem: PlanFetch.Missing })).toBe(PaywallView.Sell);
  });
});
