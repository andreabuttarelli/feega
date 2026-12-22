import Stripe from 'stripe';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AddOnKind, plansOf, type CreditPlan } from '$lib/credit-plans';
import { callsTo, on, startFakeStripe, type FakeStripe } from '$lib/server/subscription/testing/fake-stripe';
import { Currency } from '../../../../packages/pricing/src/currency';
import type { AddOnView } from './addon-subscription';
import { AddOnState } from './addon-subscription';
import { InvoiceReason } from './plan-invoices';
import { lazyPlanIndex, planInvoiceOf, planInvoiceSource, planStripe, type PlanOfPrice } from './stripe-plans';

const [SMALL, MIDDLE, LARGE] = plansOf(AddOnKind.AiCredits) as readonly CreditPlan[];
const PERIOD_END = 1_800_000_000;
const ORG = '11111111-1111-4111-8111-111111111111';
const META = { app: 'feega', org_id: ORG, feega_kind: 'ai_credits', plan: 'credits_20' };

const PRICES = [
  { id: 'price_small', lookup_key: SMALL.lookupKeys.eur, currency: 'eur' },
  { id: 'price_middle', lookup_key: MIDDLE.lookupKeys.eur, currency: 'eur' },
  { id: 'price_large', lookup_key: LARGE.lookupKeys.eur, currency: 'eur' }
].map((price) => ({ object: 'price', active: true, ...price }));

const planOfPrice: PlanOfPrice = (id) => ({ price_small: SMALL, price_middle: MIDDLE, price_large: LARGE })[id];

const line = (price: string, amount: number, proration = false) => ({
  object: 'line_item',
  amount,
  pricing: { type: 'price_details', price_details: { price } },
  parent: { type: 'subscription_item_details', subscription_item_details: { proration } },
  period: { start: PERIOD_END - 100, end: PERIOD_END }
});

const invoice = (over: Record<string, unknown> = {}) => ({
  object: 'invoice',
  id: 'in_1',
  status: 'paid',
  billing_reason: 'subscription_cycle',
  amount_paid: 2440,
  total: 2440,
  total_excluding_tax: 2000,
  parent: { type: 'subscription_details', subscription_details: { metadata: META } },
  lines: { object: 'list', data: [line('price_small', 2000)] },
  ...over
});

const view = (over: Partial<AddOnView> = {}): AddOnView => ({
  id: 'sub_credits',
  customerId: 'cus_1',
  itemId: 'si_credits',
  plan: SMALL,
  pendingPlan: null,
  currency: Currency.Eur,
  state: AddOnState.Active,
  renewsAt: new Date(PERIOD_END * 1000).toISOString(),
  endsAt: null,
  scheduleId: null,
  paymentFailedAt: null,
  ...over
});

let fake: FakeStripe;
let stripe: Stripe;

beforeAll(async () => {
  fake = await startFakeStripe();
  const url = new URL(fake.url);
  stripe = new Stripe('sk_test_fake', { host: url.hostname, port: url.port, protocol: 'http' });
});

afterAll(() => fake.close());

beforeEach(() => {
  fake.requests.length = 0;
  fake.routes.clear();
  on(fake, 'GET', '/v1/prices', ({ query }: { query: URLSearchParams }) => {
    const wanted = [...query.keys()].filter((key) => key.startsWith('lookup_keys')).map((key) => query.get(key));

    return { object: 'list', data: PRICES.filter((price) => wanted.includes(price.lookup_key)), has_more: false };
  });
});

const adapter = () => planStripe(stripe, lazyPlanIndex(stripe));

describe('what a Stripe invoice means for credits', () => {
  it('reads a renewal as the plan, the org and the end of the month', () => {
    expect(planInvoiceOf(invoice() as never, planOfPrice)).toEqual({
      id: 'in_1',
      orgId: ORG,
      plan: SMALL,
      currency: 'eur',
      reason: InvoiceReason.Cycle,
      paid: true,
      amountPaid: 2440,
      totalExcludingTax: 2000,
      prorationNet: 0,
      periodEnd: new Date(PERIOD_END * 1000)
    });
  });

  it('adds up the proration lines of an upgrade, the credit for the old plan taking away from the new', () => {
    const upgrade = invoice({ billing_reason: 'subscription_update', lines: { data: [line('price_small', -500, true), line('price_large', 4500, true)] } });

    expect(planInvoiceOf(upgrade as never, planOfPrice)).toMatchObject({ reason: InvoiceReason.Update, prorationNet: 4000 });
  });

  it('is not an invoice of ours when it is Pro, another app or an unknown price', () => {
    const pro = invoice({ parent: { subscription_details: { metadata: { app: 'feega', org_id: ORG, credits: '500' } } } });
    const unknown = invoice({ lines: { data: [line('price_unknown', 2000)] } });

    expect(planInvoiceOf(pro as never, planOfPrice)).toBeNull();
    expect(planInvoiceOf(unknown as never, planOfPrice)).toBeNull();
  });

  it('says an open invoice is not paid', () => {
    expect(planInvoiceOf(invoice({ status: 'open' }) as never, planOfPrice)).toMatchObject({ paid: false });
  });
});

describe('talking to Stripe', () => {
  it('opens a subscription checkout for the plan, tagged as credits and carrying no credits value of its own', async () => {
    on(fake, 'POST', '/v1/checkout/sessions', { object: 'checkout.session', id: 'cs_1', url: 'https://checkout.test/cs_1' });

    const url = await adapter().checkout({ orgId: ORG, customerId: 'cus_1', plan: MIDDLE, currency: Currency.Eur, successUrl: 'https://feega.test/ok', cancelUrl: 'https://feega.test/no' });

    const [request] = callsTo(fake, 'POST', '/v1/checkout/sessions');
    expect(url).toBe('https://checkout.test/cs_1');
    expect(request.form.get('mode')).toBe('subscription');
    expect(request.form.get('line_items[0][price]')).toBe('price_middle');
    expect(request.form.get('subscription_data[metadata][feega_kind]')).toBe('ai_credits');
    expect(request.form.get('subscription_data[metadata][org_id]')).toBe(ORG);
    expect(request.form.get('subscription_data[trial_period_days]')).toBeNull();
    expect(request.form.get('subscription_data[metadata][credits]')).toBeNull();
    expect(request.form.get('allow_promotion_codes')).toBeNull();
  });

  it('prices the dollar checkout from the dollar lookup key', async () => {
    on(fake, 'GET', '/v1/prices', ({ query }: { query: URLSearchParams }) => ({ object: 'list', data: query.get('lookup_keys[0]') === MIDDLE.lookupKeys.usd ? [{ object: 'price', id: 'price_middle_usd', active: true, lookup_key: MIDDLE.lookupKeys.usd, currency: 'usd' }] : [], has_more: false }));
    on(fake, 'POST', '/v1/checkout/sessions', { object: 'checkout.session', id: 'cs_2', url: 'https://checkout.test/cs_2' });

    await adapter().checkout({ orgId: ORG, customerId: 'cus_1', plan: MIDDLE, currency: Currency.Usd, successUrl: 'a', cancelUrl: 'b' });

    expect(callsTo(fake, 'POST', '/v1/checkout/sessions')[0].form.get('line_items[0][price]')).toBe('price_middle_usd');
  });

  it('upgrades at once, invoicing the difference now, and answers the invoice it charged', async () => {
    on(fake, 'POST', '/v1/subscriptions/sub_credits', { object: 'subscription', id: 'sub_credits', latest_invoice: invoice({ id: 'in_up', billing_reason: 'subscription_update', lines: { data: [line('price_small', -500, true), line('price_large', 4500, true)] } }) });

    const charged = await adapter().upgrade(view(), LARGE);

    const [request] = callsTo(fake, 'POST', '/v1/subscriptions/sub_credits');
    expect(request.form.get('items[0][id]')).toBe('si_credits');
    expect(request.form.get('items[0][price]')).toBe('price_large');
    expect(request.form.get('proration_behavior')).toBe('always_invoice');
    expect(request.form.get('payment_behavior')).toBe('error_if_incomplete');
    expect(charged).toMatchObject({ id: 'in_up', prorationNet: 4000 });
  });

  it('plans a downgrade as a second phase after the current one', async () => {
    const phase = { start_date: PERIOD_END - 100, end_date: PERIOD_END, items: [{ price: 'price_large', quantity: 1 }] };
    on(fake, 'POST', '/v1/subscription_schedules', { object: 'subscription_schedule', id: 'sub_sched_1', phases: [phase] });
    on(fake, 'POST', '/v1/subscription_schedules/sub_sched_1', { object: 'subscription_schedule', id: 'sub_sched_1' });

    await adapter().scheduleDowngrade(view({ plan: LARGE }), SMALL);

    expect(callsTo(fake, 'POST', '/v1/subscription_schedules')[0].form.get('from_subscription')).toBe('sub_credits');
    const [update] = callsTo(fake, 'POST', '/v1/subscription_schedules/sub_sched_1');
    expect(update.form.get('phases[0][items][0][price]')).toBe('price_large');
    expect(update.form.get('phases[1][items][0][price]')).toBe('price_small');
    expect(update.form.get('end_behavior')).toBe('release');
  });

  it('cancels at the end of the period and resumes, on the subscription it was given', async () => {
    on(fake, 'POST', '/v1/subscriptions/sub_credits', { object: 'subscription', id: 'sub_credits' });

    await adapter().cancelAtPeriodEnd('sub_credits');
    await adapter().resume('sub_credits');

    const [cancel, resume] = callsTo(fake, 'POST', '/v1/subscriptions/sub_credits');
    expect(cancel.form.get('cancel_at_period_end')).toBe('true');
    expect(resume.form.get('cancel_at_period_end')).toBe('false');
  });

  it('releases a schedule only when there is one', async () => {
    on(fake, 'POST', '/v1/subscription_schedules/sub_sched_9/release', { object: 'subscription_schedule', id: 'sub_sched_9' });

    await adapter().releaseSchedule(view());
    await adapter().releaseSchedule(view({ scheduleId: 'sub_sched_9' }));

    expect(fake.requests.filter((request) => request.path.endsWith('/release'))).toHaveLength(1);
  });
});

describe('reading what Stripe says about paid invoices', () => {
  it('lists the latest paid invoices of one subscription and keeps only credits ones', async () => {
    on(fake, 'GET', '/v1/invoices', { object: 'list', has_more: false, data: [invoice(), invoice({ id: 'in_pro', parent: { subscription_details: { metadata: { app: 'feega', org_id: ORG } } } })] });

    const invoices = await planInvoiceSource(stripe, lazyPlanIndex(stripe)).recent('sub_credits');

    const [request] = callsTo(fake, 'GET', '/v1/invoices');
    expect(request.query.get('subscription')).toBe('sub_credits');
    expect(request.query.get('status')).toBe('paid');
    expect(invoices.map((one) => one.id)).toEqual(['in_1']);
  });

  it('sums what was refunded of what was paid', async () => {
    on(fake, 'GET', '/v1/invoice_payments', {
      object: 'list',
      has_more: false,
      data: [{ object: 'invoice_payment', amount_paid: 2440, payment: { type: 'payment_intent', payment_intent: { object: 'payment_intent', latest_charge: { object: 'charge', amount_refunded: 1220 } } } }]
    });

    expect(await planInvoiceSource(stripe, lazyPlanIndex(stripe)).refund('in_1')).toEqual({ refunded: 1220, paid: 2440 });
  });

  it('reads the first invoice of a checkout the customer came back from, for its own team only', async () => {
    on(fake, 'GET', '/v1/checkout/sessions/cs_1', { object: 'checkout.session', id: 'cs_1', mode: 'subscription', metadata: META, subscription: { object: 'subscription', id: 'sub_credits', latest_invoice: invoice({ billing_reason: 'subscription_create' }) } });
    on(fake, 'GET', '/v1/checkout/sessions/cs_pack', { object: 'checkout.session', id: 'cs_pack', mode: 'payment', metadata: { app: 'feega', org_id: ORG, credits: '1000' } });

    const source = planInvoiceSource(stripe, lazyPlanIndex(stripe));

    expect(await source.ofCheckout('cs_1')).toMatchObject({ orgId: ORG, invoice: { id: 'in_1', reason: InvoiceReason.Create } });
    expect(await source.ofCheckout('cs_pack')).toBeNull();
  });
});
