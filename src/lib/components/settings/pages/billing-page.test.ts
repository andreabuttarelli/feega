import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import { BillingPlan } from '$lib/billing-plan';
import { CheckoutOutcome } from '$lib/billing-path';
import { CloudInterval } from '$lib/cloud-pricing';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { SubscriptionState } from '$lib/subscription';
import { AddOnKind, AddOnState, plansOf } from '$lib/credit-plans';
import { Access } from '$lib/credits-view';
import { CreditCurrency, topUpsIn } from '$lib/credit-ladder';
import type { SubscriptionOverview } from '$lib/server/subscription/manage';
import BillingPage from './BillingPage.svelte';

type Data = Parameters<typeof BillingPage>[1]['data'];

const FREE: Data = { plan: BillingPlan.Free, canManage: true, editors: 2, seatsPaid: 0, renewsAt: null, endsAt: null, pastDue: false, interval: null, currency: Currency.Eur, currencies: [Currency.Eur], billedCurrency: null, subscription: null, credits: null, access: Access.Full, machinesStopAt: null, creditsOff: false };
const CLOUD: Data = { plan: BillingPlan.Cloud, canManage: true, editors: 3, seatsPaid: 3, renewsAt: '2026-12-21T00:00:00.000Z', endsAt: null, pastDue: false, interval: CloudInterval.Annual, currency: Currency.Eur, currencies: [Currency.Eur, Currency.Usd], billedCurrency: Currency.Eur, subscription: null, credits: null, access: Access.Full, machinesStopAt: null, creditsOff: false };

const html = (data: Data, outcome = CheckoutOutcome.None, sessionId: string | null = null) => render(BillingPage, { props: { data, outcome, sessionId } }).body;

describe('billing page, Feega credits', () => {
  const plans = plansOf(AddOnKind.AiCredits);
  const packs = topUpsIn(CreditCurrency.Eur);
  const credits = { balance: 1234, monthly: 0, extra: 1234, aiUsed: 0, machineUsed: 0, monthlyEndsAt: null, currency: CreditCurrency.Eur, packs, plans, plansOpen: true, plan: null };
  const plan = { id: 'sub_1', customerId: 'cus_1', itemId: 'si_1', plan: plans[1], pendingPlan: null, currency: Currency.Eur, state: AddOnState.Active, renewsAt: '2027-01-23T12:00:00.000Z', endsAt: null, scheduleId: null, paymentFailedAt: null };
  const subscribed = { ...credits, balance: 4384, monthly: 3150, extra: 1234, monthlyEndsAt: '2027-01-23T12:00:00.000Z', plan };

  it('puts three plans first without one, the middle recommended, and the top up as a line of text', () => {
    const body = html({ ...FREE, credits });

    expect(body.match(/data-testid="credits-plan-choose"/g)).toHaveLength(3);
    expect(body).toContain('2,000 credits');
    expect(body).toContain('5,000 credits');
    expect(body).toContain('10,000 credits');
    expect(body.match(/recommended/g)).toHaveLength(1);
    expect(body).toContain('data-testid="credits-topup-open"');
    expect(body).toContain('from €16.67 per 1,000 credits. A plan is €10.');
    expect(body).not.toContain('data-testid="credits-buy"');
  });

  it('splits the squares by AI and machines with a legend, and no line of text for it', () => {
    const body = html({ ...FREE, credits: { ...subscribed, aiUsed: 1300, machineUsed: 550 } as never });

    expect(body).toContain('data-testid="credits-legend"');
    expect(body).toContain('AI 1,300');
    expect(body).toContain('Machines 550');
    expect(body).toContain('class="ai');
    expect(body).toContain('class="machine');
    expect(body).not.toContain('Used this month');
    expect(body.match(/data-testid="credits-balance"/g)).toHaveLength(1);
  });

  it('says when the machines stop once the credits are out, and what to do', () => {
    const body = html({ ...FREE, credits: { ...subscribed, balance: 0, monthly: 0, extra: 0 }, machinesStopAt: '2026-12-23T15:30:00.000Z' } as never);

    expect(body).toContain('data-testid="credits-out"');
    expect(body).toContain('Your credits are out');
    expect(body).toContain('15:30 UTC');
    expect(body).toContain('Top up');
    expect(body).not.toContain('Almost out');
  });

  it('shows the balance as loading while a purchase that just came back is being confirmed', () => {
    const body = html({ ...FREE, credits: subscribed }, CheckoutOutcome.Paid, 'cs_test_1');

    expect(body).toContain('aria-busy="true"');
    expect(body).not.toContain('data-testid="credits-balance"');
  });

  it('shows the balance, not a loading state, when nothing is being confirmed', () => {
    expect(html({ ...FREE, credits: subscribed })).not.toContain('aria-busy="true"');
  });

  it('says in one place that credits are off, and keeps the Pro page', () => {
    const body = html({ ...FREE, credits: null, creditsOff: true } as never);

    expect(body).toContain('data-testid="credits-off"');
    expect(body).toContain('Feega credits are off');
    expect(body).toContain('billing-upgrade-button');
  });

  it('does not say credits are off when they are on but could not be read', () => {
    expect(html({ ...FREE, credits: null, creditsOff: false } as never)).not.toContain('data-testid="credits-off"');
  });

  it('prints no balance line under the top up link', () => {
    expect(html({ ...FREE, credits })).not.toContain('credits-balance-none');
  });

  it.each([
    ['read_and_export', 'readable and you can export them'],
    ['read_only', 'Nobody was removed']
  ])('says what a team can still do when its standing is %s', (access, text) => {
    const body = html({ ...FREE, credits: subscribed, access } as never);

    expect(body).toContain('data-testid="credits-access"');
    expect(body).toContain(text);
  });

  it('says nothing about access when everything is in order', () => {
    expect(html({ ...FREE, credits: subscribed, access: 'full' } as never)).not.toContain('data-testid="credits-access"');
  });

  it('says plainly that the credits are out, and that work on their own computer stays free', () => {
    const body = html({ ...FREE, credits: { ...subscribed, balance: 0, monthly: 0, extra: 0 } });

    expect(body).toContain('data-testid="credits-out"');
    expect(body).toContain('Your credits are out');
    expect(body).toContain('on your own computer for free');
    expect(body).not.toContain('data-testid="credits-almost"');
  });

  it('says what an hour of a machine and a small edit cost, and promises nothing as coming soon', () => {
    const body = html({ ...FREE, credits: subscribed });

    expect(body).toContain('data-testid="credits-costs"');
    expect(body).toContain('20 credits an hour');
    expect(body).toContain('nothing while it sleeps');
    expect(body).not.toContain('Coming soon');
  });

  it('shows the credits left as one picture with its text, the renewal and the extra credits', () => {
    const body = html({ ...FREE, credits: subscribed });

    expect(body).toContain('aria-label="3,150 of 5,000 credits left"');
    expect(body).toContain('data-testid="credits-balance"');
    expect(body).toContain('Renews 23 January 2027');
    expect(body).toContain('1,234 left, used after the plan');
    expect(body).toContain('data-testid="credits-plan-cancel"');
    expect(body).toContain('data-testid="credits-plan-change"');
  });

  it('draws a hundred squares for a plan of 10,000', () => {
    const body = html({ ...FREE, credits: { ...subscribed, monthly: 10000, plan: { ...plan, plan: plans[2] } } });

    expect(body).toContain('aria-label="10,000 of 10,000 credits left"');
    expect(body.match(/<s class="on[ "]/g)?.length).toBe(100);
  });

  it('keeps the plan size when the balance is over the plan', () => {
    const body = html({ ...FREE, credits: { ...subscribed, monthly: 6200 } });

    expect(body).toContain('6,200');
    expect(body).toContain('aria-label="6,200 of 5,000 credits left"');
  });

  it('says almost out, ending and payment failed in words', () => {
    const almost = html({ ...FREE, credits: { ...subscribed, monthly: 300 } });
    const ending = html({ ...FREE, credits: { ...subscribed, plan: { ...plan, state: AddOnState.Ending, endsAt: '2027-01-23T12:00:00.000Z' } } });
    const failed = html({ ...FREE, credits: { ...subscribed, plan: { ...plan, state: AddOnState.PastDue } } });

    expect(almost).toContain('Almost out. The plan renews on 23 January 2027.');
    expect(ending).toContain('data-testid="credits-plan-resume"');
    expect(ending).toContain('Your plan ends on 23 January 2027');
    expect(failed).toContain('The last payment failed');
    expect(failed).not.toContain('data-testid="credits-plan-change"');
  });

  it('shows someone who cannot manage billing the balance and no button that changes it', () => {
    const body = html({ ...FREE, canManage: false, credits: subscribed });

    expect(body).toContain('Only an owner can change billing.');
    expect(body).toContain('3,150');
    expect(body).not.toContain('data-testid="credits-plan-cancel"');
    expect(body).not.toContain('data-testid="credits-topup-open"');
    expect(html({ ...FREE, canManage: false, credits })).not.toContain('data-testid="credits-plan-choose"');
  });

  it('shows dollar plans with fewer credits and dearer top ups', () => {
    const body = html({ ...FREE, credits: { ...credits, currency: CreditCurrency.Usd, packs: topUpsIn(CreditCurrency.Usd) } });

    expect(body).toContain('1,800 credits');
    expect(body).toContain('4,500 credits');
    expect(body).toContain('9,000 credits');
    expect(body).toContain('$20');
    expect(body).toContain('from $18.52 per 1,000 credits. A plan is $11.11.');
  });

  it('leaves the plans out while Feega models are off, and keeps team and invoices', () => {
    const body = html({ ...FREE, credits: { ...credits, plansOpen: false } });

    expect(body).not.toContain('data-testid="credits-plan-choose"');
    expect(body).toContain('>Team<');
    expect(body).toContain('Invoices');
  });

  it('puts the Pro plans one click away, on their own view', () => {
    const body = html({ ...FREE, credits });

    expect(body).toContain('data-testid="billing-see-plans"');
    expect(body).not.toContain('data-testid="billing-upgrade-button"');
  });

  it('keeps the old page when the balance could not be read', () => {
    expect(html(FREE)).not.toContain('data-testid="billing-credits"');
  });
});

describe('billing page, the Pro row and the headline', () => {
  const plans = plansOf(AddOnKind.AiCredits);
  const credits = { balance: 1234, monthly: 0, extra: 1234, aiUsed: 0, machineUsed: 0, monthlyEndsAt: null, currency: CreditCurrency.Eur, packs: topUpsIn(CreditCurrency.Eur), plans, plansOpen: true, plan: null };
  const seats = (seatsPaid: number, editors: number) => html({ ...FREE, credits, seatsPaid, editors } as never);

  it('says the headline sells machines too, and that your own computer stays free', () => {
    const body = seats(0, 2);

    expect(body).toContain('Run agents and machines on Feega credits');
    expect(body).toContain('Your own computer or server stays free');
  });

  it('offers the 300 credits when nothing is paid', () => {
    expect(seats(0, 2)).toContain('300 credits a month each');
  });

  it('says plainly how many seats are paid and in use, with the credits they bring', () => {
    expect(seats(3, 3)).toContain('3 seats paid, all in use. Each brings 300 credits a month');
    expect(seats(3, 2)).toContain('3 seats paid, 2 in use. Each brings 300 credits a month');
    expect(seats(3, 0)).toContain('3 seats paid, 0 in use');
    expect(seats(2, 5)).toContain('2 seats paid, 3 more can only read. Each brings 300 credits a month');
  });

  it('never says paid of editors', () => {
    expect(seats(3, 2)).not.toContain('3 of 2');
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
