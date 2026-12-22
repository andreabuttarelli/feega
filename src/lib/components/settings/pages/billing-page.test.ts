import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import { BillingPlan } from '$lib/billing-plan';
import { CheckoutOutcome } from '$lib/billing-path';
import { CloudInterval } from '$lib/cloud-pricing';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { SubscriptionState } from '$lib/subscription';
import { AddOnKind, AddOnState, plansOf } from '$lib/credit-plans';
import type { SubscriptionOverview } from '$lib/server/subscription/manage';
import BillingPage from './BillingPage.svelte';

type Data = Parameters<typeof BillingPage>[1]['data'];

const FREE: Data = { plan: BillingPlan.Free, canManage: true, editors: 2, seatsPaid: 0, renewsAt: null, endsAt: null, pastDue: false, interval: null, currency: Currency.Eur, currencies: [Currency.Eur], billedCurrency: null, subscription: null, credits: null };
const CLOUD: Data = { plan: BillingPlan.Cloud, canManage: true, editors: 3, seatsPaid: 3, renewsAt: '2026-12-21T00:00:00.000Z', endsAt: null, pastDue: false, interval: CloudInterval.Annual, currency: Currency.Eur, currencies: [Currency.Eur, Currency.Usd], billedCurrency: Currency.Eur, subscription: null, credits: null };

const html = (data: Data, outcome = CheckoutOutcome.None) => render(BillingPage, { props: { data, outcome } }).body;

describe('billing page, Feega credits', () => {
  const plans = plansOf(AddOnKind.AiCredits);
  const credits = { balance: 1234, monthly: 0, extra: 1234, monthlyEndsAt: null, packs: [{ price: 10, credits: 1000 }, { price: 20, credits: 2000 }], plans, soon: [25, 50, 100], plansOpen: true, plan: null };
  const subscribed = { ...credits, balance: 1534, monthly: 300, extra: 1234, monthlyEndsAt: '2027-01-23T12:00:00.000Z', plan: { id: 'sub_1', customerId: 'cus_1', itemId: 'si_1', plan: plans[0], pendingPlan: null, currency: Currency.Eur, state: AddOnState.Active, renewsAt: '2027-01-23T12:00:00.000Z', endsAt: null, scheduleId: null, paymentFailedAt: null } };

  it('shows the balance and one buy button per pack to the owner', () => {
    const body = html({ ...FREE, credits });

    expect(body).toContain('data-testid="credits-balance"');
    expect(body).toContain('1,234 credits left');
    expect(body.match(/data-testid="credits-buy"/g)).toHaveLength(2);
  });

  it('shows the balance without buy buttons to someone who cannot manage billing', () => {
    const body = html({ ...FREE, canManage: false, credits });

    expect(body).toContain('1,234 credits left');
    expect(body).not.toContain('data-testid="credits-buy"');
    expect(body).not.toContain('data-testid="credits-plan-choose"');
  });

  it('leaves the credits out when the balance could not be read', () => {
    expect(html(FREE)).not.toContain('data-testid="billing-credits"');
  });

  it('lists the three monthly plans with their credits and + VAT, and no compute checkout', () => {
    const body = html({ ...FREE, credits });

    expect(body.match(/data-testid="credits-plan-choose"/g)).toHaveLength(3);
    expect(body).toContain('2,000 credits a month');
    expect(body).toContain('5,000 credits a month');
    expect(body).toContain('10,000 credits a month');
    expect(body).toContain('Cloud compute plans, coming soon');
    expect(body).not.toContain('data-testid="compute-choose"');
  });

  it('splits the balance into this month and extra when there is a plan', () => {
    const body = html({ ...FREE, credits: subscribed });

    expect(body).toContain('300 left this month');
    expect(body).toContain('1,234 extra credits');
    expect(body).toContain('Current plan');
    expect(body).toContain('data-testid="credits-plan-cancel"');
  });

  it('offers to keep a plan that is ending, and says the payment failed when it did', () => {
    const ending = html({ ...FREE, credits: { ...subscribed, plan: { ...subscribed.plan, state: AddOnState.Ending, endsAt: '2027-01-23T12:00:00.000Z' } } });
    const failed = html({ ...FREE, credits: { ...subscribed, plan: { ...subscribed.plan, state: AddOnState.PastDue } } });

    expect(ending).toContain('data-testid="credits-plan-resume"');
    expect(failed).toContain('The last payment failed');
  });

  it('hides the plans while Feega models are off', () => {
    expect(html({ ...FREE, credits: { ...credits, plansOpen: false } })).not.toContain('data-testid="credits-plan-choose"');
  });
});

describe('billing page, Free editor', () => {
  it('names the plan, offers the upgrade and the annual price with its saving', () => {
    const body = html(FREE);

    expect(body).toContain('Free editor');
    expect(body).toContain('data-testid="billing-upgrade-button"');
    expect(body).not.toContain('data-testid="billing-manage"');
    expect(body).toContain('€12');
    expect(body).toContain('save 20%');
    expect(body).toContain('billed €144 per editor, yearly');
  });

  it('lists what Cloud includes and the FAQ', () => {
    const body = html(FREE);

    expect(body).toContain('Shared sessions, one link to review live');
    expect(body).toContain('Comments on elements, from your phone');
    expect(body).toContain('MCP for agents');
    expect(body).toContain('Unlimited viewers, free');
    expect(body).toContain('Who pays?');
    expect(body).toContain('Editors. Every owner, admin and member takes a seat.');
    expect(body).toContain('Yes. Invite as many viewers as you want');
  });
});

describe('billing page, Cloud', () => {
  it('leads with the current plan: seats, price per editor, interval and renewal', () => {
    const body = html(CLOUD);

    expect(body).toContain('data-testid="billing-current"');
    expect(body).toContain('Feega Cloud');
    expect(body).toContain('current plan');
    expect(body).toContain('3 / 3');
    expect(body).toContain('€12');
    expect(body).toContain('billed yearly');
    expect(body).toContain('21 December 2026');
    expect(body).toContain('data-testid="billing-manage"');
  });

  it('prices a monthly plan at the monthly rate', () => {
    const body = html({ ...CLOUD, interval: CloudInterval.Monthly });

    expect(body).toContain('€15');
    expect(body).toContain('billed monthly');
  });

  it('hides the pricing toggle, the upgrade and the plan cards', () => {
    const body = html(CLOUD);

    expect(body).not.toContain('data-testid="interval-annual"');
    expect(body).not.toContain('data-testid="billing-upgrade-button"');
    expect(body).not.toContain('data-testid="billing-upgrade"');
    expect(body).not.toContain('Free editor');
  });

  it('offers a small downgrade to free through the portal', () => {
    const body = html(CLOUD);

    expect(body).toContain('data-testid="billing-downgrade"');
    expect(body).toContain('downgrade to free');
  });

  it('warns about a failed payment', () => {
    const body = html({ ...CLOUD, pastDue: true });

    expect(body).toContain('Your last payment failed');
    expect(body).toContain('payment failed');
  });

  it('shows the end date of a canceled plan instead of a renewal', () => {
    const body = html({ ...CLOUD, endsAt: '2027-01-01T00:00:00.000Z' });

    expect(body).toContain('1 January 2027');
    expect(body).toContain('Cloud is canceled');
    expect(body).not.toContain('21 December 2026');
  });
});

describe('billing page, read only', () => {
  it('disables the free upgrade and says who can change billing', () => {
    const free = html({ ...FREE, canManage: false });

    expect(free).toContain('Only the workspace owner can change billing');
    expect(free).toMatch(/data-testid="billing-upgrade-button"[^>]*disabled|disabled[^>]*data-testid="billing-upgrade-button"/);
  });

  it('shows the current plan without actions to a non-owner', () => {
    const body = html({ ...CLOUD, canManage: false });

    expect(body).toContain('data-testid="billing-current"');
    expect(body).toContain('ask the owner to manage billing');
    expect(body).not.toContain('data-testid="billing-manage"');
    expect(body).not.toContain('data-testid="billing-downgrade"');
  });
});

describe('billing page, back from Stripe', () => {
  it('confirms a payment and a canceled checkout', () => {
    expect(html(FREE, CheckoutOutcome.Paid)).toContain('Payment received');
    expect(html(FREE, CheckoutOutcome.Canceled)).toContain('Checkout canceled');
  });
});

describe('billing page, currency', () => {
  const USD_FREE: Data = { ...FREE, currency: Currency.Usd, currencies: [Currency.Eur, Currency.Usd] };

  it('prices the plan in dollars for a dollar visitor, and says what it bills in', () => {
    const body = html(USD_FREE);

    expect(body).toContain('$12');
    expect(body).toContain('billed $144 per editor, yearly');
    expect(body).toContain('Billed in USD');
    expect(body).not.toContain('€');
  });

  it('says it bills in euros to a euro visitor', () => {
    expect(html(FREE)).toContain('Billed in EUR');
  });

  it('offers the switch only where both currencies can be charged', () => {
    expect(html(USD_FREE)).toContain('data-testid="currency-USD"');
    expect(html(FREE)).not.toContain('data-testid="currency-USD"');
  });

  it('shows no switch to a team that already pays, and prices it in its billing currency', () => {
    const body = html({ ...CLOUD, currency: Currency.Usd, billedCurrency: Currency.Usd });

    expect(body).not.toContain('data-testid="currency-USD"');
    expect(body).toContain('$12');
  });
});

const OVERVIEW: SubscriptionOverview = {
  entitlements: { state: SubscriptionState.Active, paidFeatures: true, editorsAllowed: 3, trialDaysLeft: null, graceEndsAt: null, endsAt: null },
  currency: 'eur',
  interval: CloudInterval.Monthly,
  pendingInterval: null,
  renewsAt: '2026-12-21T00:00:00.000Z',
  editorsBilled: 12,
  editors: [
    { userId: 'u1', email: 'ana@example.com', name: 'Ana', role: 'owner' },
    { userId: 'u2', email: 'bo@example.com', name: null, role: 'developer' }
  ],
  bands: [
    { first: 1, last: 3, count: 3, perEditor: 15, subtotal: 45 },
    { first: 4, last: 10, count: 7, perEditor: 13, subtotal: 91 },
    { first: 11, last: 25, count: 2, perEditor: 11, subtotal: 22 }
  ]
};

const withSub = (over: Partial<SubscriptionOverview> = {}): Data => ({ ...CLOUD, interval: CloudInterval.Monthly, subscription: { ...OVERVIEW, ...over } });

describe('billing page, subscription status', () => {
  it('a trial says how many days are left', () => {
    const body = html(withSub({ entitlements: { ...OVERVIEW.entitlements, state: SubscriptionState.Trial, trialDaysLeft: 5 } }));

    expect(body).toMatch(/data-testid="subscription-status"[^>]*>[\s\S]*trial[\s\S]*5 days left/);
  });

  it('an active plan shows the renewal day and the editors billed, with no invoice amount to load', () => {
    const body = html(withSub());

    expect(body).toContain('21 December 2026');
    expect(body).not.toContain('subscription-invoice');
    expect(body).toContain('data-testid="subscription-editors"');
  });

  it('breaks the editors into one line per price band', () => {
    const body = html(withSub());

    expect(body).toContain('editors 1–3 · 3 × €15 / month');
    expect(body).toContain('editors 4–10 · 7 × €13 / month');
    expect(body).toContain('editors 11–25 · 2 × €11 / month');
    expect(body).toContain('€91');
  });

  it('shows the band prices per year on an annual plan', () => {
    const body = html(withSub({ interval: CloudInterval.Annual, bands: [{ first: 1, last: 3, count: 2, perEditor: 144, subtotal: 288 }] }));

    expect(body).toContain('editors 1–3 · 2 × €144 / year');
  });

  it('an open last band reads as 26+', () => {
    const body = html(withSub({ bands: [{ first: 26, last: null, count: 1, perEditor: 9, subtotal: 9 }] }));

    expect(body).toContain('editors 26+ · 1 × €9 / month');
  });

  it('lists who is billed and links to team management', () => {
    const body = html(withSub());

    expect(body).toContain('Ana');
    expect(body).toContain('bo@example.com');
    expect(body).toContain('href="/app/team"');
  });

  it('a failed payment shows the grace banner with the day paid features stop', () => {
    const body = html(withSub({ entitlements: { ...OVERVIEW.entitlements, state: SubscriptionState.PastDue, graceEndsAt: '2026-12-26T00:00:00.000Z' } }));

    expect(body).toContain('payment failed');
    expect(body).toContain('Paid features stay on until 26 December 2026');
  });

  it('after the grace window the banner says paid features are locked and the free editor still works', () => {
    const body = html(withSub({ entitlements: { ...OVERVIEW.entitlements, state: SubscriptionState.Locked, paidFeatures: false } }));

    expect(body).toContain('Paid features are locked');
    expect(body).toContain('The free editor still works');
  });

  it('a canceled plan says until when it runs and offers resume instead of cancel', () => {
    const body = html(withSub({ entitlements: { ...OVERVIEW.entitlements, endsAt: '2027-01-21T00:00:00.000Z' } }));

    expect(body).toContain('data-testid="subscription-resume"');
    expect(body).not.toContain('data-testid="subscription-cancel"');
    expect(body).toContain('21 January 2027');
  });

  it('an active monthly plan offers switch to annual and cancel', () => {
    const body = html(withSub());

    expect(body).toContain('switch to annual');
    expect(body).toContain('data-testid="subscription-cancel"');
  });

  it('a pending switch names the interval and the day', () => {
    const body = html(withSub({ pendingInterval: CloudInterval.Annual }));

    expect(body).toContain('data-testid="subscription-pending"');
  });

  it('a member who cannot bill sees the status but no change buttons', () => {
    const body = html({ ...withSub(), canManage: false });

    expect(body).toContain('data-testid="subscription-facts"');
    expect(body).not.toContain('data-testid="subscription-actions"');
  });
});
