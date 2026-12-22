import type Stripe from 'stripe';
import { ADD_ON_PLANS, AddOnKind, sellable, type CreditPlan } from '$lib/credit-plans';
import { Currency } from '../../../../packages/pricing/src/currency';
import type { AddOnView } from './addon-subscription';
import { creditCurrencyOf } from '$lib/credit-ladder';
import { InvoiceReason, type CheckoutInvoice, type PlanInvoice, type PlanInvoiceSource, type Refund } from './plan-invoices';
import type { CheckoutRequest, PlanStripe } from './plan-subscription';

export type PlanStripeClient = Pick<Stripe, 'prices' | 'subscriptions' | 'subscriptionSchedules' | 'checkout' | 'invoices' | 'invoicePayments'>;

const APP_TAG = 'feega';
const MS_PER_SECOND = 1000;
const RECENT_INVOICES = 3;
const STRIPE_MONTH = 'month';

export class NoPrice extends Error {
  constructor() {
    super('no_price');
  }
}

export type PlanOfPrice = (priceId: string) => CreditPlan | undefined;

const SELLABLE_PLANS = ADD_ON_PLANS.filter(sellable);

export async function loadPlanIndex(stripe: Pick<Stripe, 'prices'>): Promise<PlanOfPrice> {
  const keys = SELLABLE_PLANS.flatMap((plan) => [plan.lookupKeys.eur, plan.lookupKeys.usd]);
  const { data } = await stripe.prices.list({ lookup_keys: keys, limit: keys.length });
  const planOfKey = new Map(SELLABLE_PLANS.flatMap((plan) => [[plan.lookupKeys.eur, plan] as const, [plan.lookupKeys.usd, plan] as const]));
  const byPrice = new Map(data.flatMap((price) => (price.lookup_key && planOfKey.has(price.lookup_key) ? [[price.id, planOfKey.get(price.lookup_key)!] as const] : [])));

  return (priceId) => byPrice.get(priceId);
}

async function priceOf(stripe: Pick<Stripe, 'prices'>, plan: CreditPlan, currency: Currency): Promise<string> {
  const key = currency === Currency.Usd ? plan.lookupKeys.usd : plan.lookupKeys.eur;
  const { data } = await stripe.prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (!data[0]) {
    throw new NoPrice();
  }

  return data[0].id;
}

const subscriptionMetadata = (orgId: string, plan: CreditPlan) => ({ app: APP_TAG, org_id: orgId, feega_kind: AddOnKind.AiCredits, plan: plan.id });

const REASONS: Record<string, InvoiceReason> = {
  subscription_create: InvoiceReason.Create,
  subscription_cycle: InvoiceReason.Cycle,
  subscription_update: InvoiceReason.Update
};

const priceIdOf = (line: Stripe.InvoiceLineItem): string | null => {
  const price = line.pricing?.price_details?.price;

  return typeof price === 'string' ? price : (price?.id ?? null);
};

const isProration = (line: Stripe.InvoiceLineItem): boolean => line.parent?.subscription_item_details?.proration === true;

export function planInvoiceOf(invoice: Stripe.Invoice, planOfPrice: PlanOfPrice): PlanInvoice | null {
  const meta = invoice.parent?.subscription_details?.metadata ?? {};
  if (meta.app !== APP_TAG || meta.feega_kind !== AddOnKind.AiCredits || !meta.org_id) {
    return null;
  }

  const lines = invoice.lines?.data ?? [];
  const plan = lines.map((line) => planOfPrice(priceIdOf(line) ?? ''))?.find(Boolean);
  const periodEnd = Math.max(0, ...lines.map((line) => line.period?.end ?? 0));
  if (!plan || !periodEnd) {
    return null;
  }

  return {
    id: invoice.id as string,
    orgId: meta.org_id,
    plan,
    currency: creditCurrencyOf(invoice.currency),
    reason: REASONS[invoice.billing_reason ?? ''] ?? InvoiceReason.Other,
    paid: invoice.status === 'paid',
    amountPaid: invoice.amount_paid,
    totalExcludingTax: invoice.total_excluding_tax ?? invoice.total,
    prorationNet: lines.filter(isProration).reduce((sum, line) => sum + line.amount, 0),
    periodEnd: new Date(periodEnd * MS_PER_SECOND)
  };
}

export function planStripe(stripe: PlanStripeClient, planOfPrice: () => Promise<PlanOfPrice>): PlanStripe {
  const release = async (view: AddOnView) => void (view.scheduleId && (await stripe.subscriptionSchedules.release(view.scheduleId)));

  return {
    checkout: async (request: CheckoutRequest) => {
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: request.customerId,
        line_items: [{ price: await priceOf(stripe, request.plan, request.currency), quantity: 1 }],
        billing_address_collection: 'required',
        managed_payments: { enabled: true },
        success_url: request.successUrl,
        cancel_url: request.cancelUrl,
        client_reference_id: request.orgId,
        subscription_data: { metadata: subscriptionMetadata(request.orgId, request.plan) },
        metadata: subscriptionMetadata(request.orgId, request.plan)
      });
      if (!session.url) {
        throw new Error('Stripe: no checkout URL');
      }

      return session.url;
    },
    upgrade: async (view, plan) => {
      const price = await priceOf(stripe, plan, view.currency ?? Currency.Eur);
      const updated = await stripe.subscriptions.update(view.id, {
        items: [{ id: view.itemId, price }],
        proration_behavior: 'always_invoice',
        payment_behavior: 'error_if_incomplete',
        metadata: { plan: plan.id },
        expand: ['latest_invoice']
      });
      const invoice = updated.latest_invoice;

      return invoice && typeof invoice !== 'string' ? planInvoiceOf(invoice, await planOfPrice()) : null;
    },
    scheduleDowngrade: async (view, plan) => {
      await release(view);
      const price = await priceOf(stripe, plan, view.currency ?? Currency.Eur);
      const schedule = await stripe.subscriptionSchedules.create({ from_subscription: view.id });
      const [current] = schedule.phases;

      await stripe.subscriptionSchedules.update(schedule.id, {
        end_behavior: 'release',
        phases: [
          { items: [{ price: current.items[0].price as string, quantity: 1 }], start_date: current.start_date, end_date: current.end_date },
          { items: [{ price, quantity: 1 }], duration: { interval: STRIPE_MONTH, interval_count: 1 }, metadata: { plan: plan.id } }
        ]
      });
    },
    releaseSchedule: release,
    cancelAtPeriodEnd: async (id) => void (await stripe.subscriptions.update(id, { cancel_at_period_end: true })),
    resume: async (id) => void (await stripe.subscriptions.update(id, { cancel_at_period_end: false }))
  };
}

async function refundOf(stripe: Pick<Stripe, 'invoicePayments'>, invoiceId: string): Promise<Refund> {
  const { data } = await stripe.invoicePayments.list({ invoice: invoiceId, status: 'paid', expand: ['data.payment.payment_intent.latest_charge'] });
  const refund: Refund = { refunded: 0, paid: 0 };

  for (const payment of data) {
    const intent = payment.payment.payment_intent;
    const charge = intent && typeof intent !== 'string' ? intent.latest_charge : null;
    refund.paid += payment.amount_paid ?? 0;
    refund.refunded += charge && typeof charge !== 'string' ? charge.amount_refunded : 0;
  }

  return refund;
}

export function planInvoiceSource(stripe: PlanStripeClient, planOfPrice: () => Promise<PlanOfPrice>): PlanInvoiceSource {
  return {
    recent: async (subscriptionId) => {
      const index = await planOfPrice();
      const { data } = await stripe.invoices.list({ subscription: subscriptionId, status: 'paid', limit: RECENT_INVOICES });

      return data.flatMap((invoice) => planInvoiceOf(invoice, index) ?? []);
    },
    refund: (invoiceId) => refundOf(stripe, invoiceId),
    ofCheckout: async (sessionId): Promise<CheckoutInvoice | null> => {
      const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription.latest_invoice'] });
      const { app, org_id: orgId, feega_kind: kind } = session.metadata ?? {};
      if (session.mode !== 'subscription' || app !== APP_TAG || kind !== AddOnKind.AiCredits || !orgId) {
        return null;
      }

      const subscription = session.subscription;
      const invoice = subscription && typeof subscription !== 'string' ? subscription.latest_invoice : null;

      return { orgId, invoice: invoice && typeof invoice !== 'string' ? planInvoiceOf(invoice, await planOfPrice()) : null };
    }
  };
}

export const lazyPlanIndex = (stripe: Pick<Stripe, 'prices'>): (() => Promise<PlanOfPrice>) => {
  let index: Promise<PlanOfPrice> | null = null;

  return () => (index ??= loadPlanIndex(stripe).catch((e) => ((index = null), Promise.reject(e))));
};
