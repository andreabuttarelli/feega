import type Stripe from 'stripe';
import { stripe } from '$lib/server/stripe';
import { CloudInterval } from '$lib/cloud-pricing';
import { currencyOf, type Currency } from '../../../../packages/pricing/src/currency';
import { cloudPriceFor, intervalOfPriceId } from '$lib/server/cloud-price-env';
import { factsOf } from './facts';
import type { SubscriptionFacts } from './entitlements';

const CENTS_PER_UNIT = 100;
const MS_PER_SECOND = 1000;

export type SubscriptionView = {
  id: string;
  customerId: string;
  itemId: string;
  currency: Currency | null;
  interval: CloudInterval | null;
  pendingInterval: CloudInterval | null;
  scheduleId: string | null;
  facts: SubscriptionFacts;
};

export type InvoicePreview = { subtotal: number; tax: number; total: number; currency: string; dueAt: string | null };

const STRIPE_INTERVAL = { [CloudInterval.Monthly]: 'month', [CloudInterval.Annual]: 'year' } as const;

const EXPAND = ['latest_invoice', 'schedule'];

const units = (cents: number): number => cents / CENTS_PER_UNIT;

const scheduleOf = (sub: Stripe.Subscription): Stripe.SubscriptionSchedule | null => (sub.schedule && typeof sub.schedule !== 'string' ? sub.schedule : null);

function pendingIntervalOf(schedule: Stripe.SubscriptionSchedule | null): CloudInterval | null {
  const upcoming = schedule?.phases.find((phase) => phase.start_date * MS_PER_SECOND > Date.now());
  const price = upcoming?.items[0]?.price;

  return price ? intervalOfPriceId(typeof price === 'string' ? price : price.id) : null;
}

export async function readSubscription(subscriptionId: string): Promise<SubscriptionView> {
  const sub = await stripe().subscriptions.retrieve(subscriptionId, { expand: EXPAND });
  const item = sub.items.data[0];
  const schedule = scheduleOf(sub);

  return {
    id: sub.id,
    customerId: typeof sub.customer === 'string' ? sub.customer : sub.customer.id,
    itemId: item.id,
    currency: currencyOf(item.price.currency),
    interval: intervalOfPriceId(item.price.id),
    pendingInterval: pendingIntervalOf(schedule),
    scheduleId: schedule?.id ?? null,
    facts: factsOf(sub)
  };
}

export type InvoiceOverrides = { cancelAtPeriodEnd?: boolean };

function previewOf(preview: Stripe.Invoice, dueAt: string | null): InvoicePreview {
  const subtotal = preview.total_excluding_tax ?? preview.subtotal;

  return { subtotal: units(subtotal), tax: units(preview.total - subtotal), total: units(preview.total), currency: preview.currency, dueAt };
}

function upcomingInvoice(customerId: string, subscriptionId: string, overrides: InvoiceOverrides = {}): Promise<Stripe.Invoice> {
  return stripe().invoices.createPreview({
    customer: customerId,
    subscription: subscriptionId,
    ...(overrides.cancelAtPeriodEnd === undefined ? {} : { subscription_details: { cancel_at_period_end: overrides.cancelAtPeriodEnd } })
  });
}

export async function nextInvoice(view: SubscriptionView, overrides: InvoiceOverrides = {}): Promise<InvoicePreview> {
  return previewOf(await upcomingInvoice(view.customerId, view.id, overrides), view.facts.periodEndsAt);
}

export type SubscriptionRef = { id: string; customerId: string | null };

export async function readWithInvoice(ref: SubscriptionRef): Promise<{ view: SubscriptionView; invoice: InvoicePreview | null }> {
  const viewing = readSubscription(ref.id);
  const invoicing = (async () => {
    const customerId = ref.customerId ?? (await viewing).customerId;
    const preview = await upcomingInvoice(customerId, ref.id);

    return previewOf(preview, (await viewing).facts.periodEndsAt);
  })().catch((e) => {
    console.error('[subscription] next invoice unreadable', ref.id, e);
    return null;
  });

  return { view: await viewing, invoice: await invoicing };
}

export async function invoiceOnInterval(view: SubscriptionView, interval: CloudInterval): Promise<InvoicePreview> {
  const price = view.currency ? cloudPriceFor(view.currency, interval) : undefined;
  if (!price) {
    throw new Error('no_price');
  }

  const preview = await stripe().invoices.createPreview({
    customer: view.customerId,
    automatic_tax: { enabled: true },
    subscription_details: { items: [{ price, quantity: view.facts.editors }] }
  });

  return previewOf(preview, view.facts.periodEndsAt);
}

export async function planIntervalChange(view: SubscriptionView, interval: CloudInterval): Promise<void> {
  if (interval === view.interval) {
    if (view.scheduleId) {
      await stripe().subscriptionSchedules.release(view.scheduleId);
    }
    return;
  }

  const price = view.currency ? cloudPriceFor(view.currency, interval) : undefined;
  if (!price) {
    throw new Error('no_price');
  }

  const sub = await stripe().subscriptions.retrieve(view.id);
  const item = sub.items.data[0];
  const schedule = await stripe().subscriptionSchedules.create({ from_subscription: view.id });
  const current = schedule.phases[0];

  await stripe().subscriptionSchedules.update(schedule.id, {
    end_behavior: 'release',
    phases: [
      { items: [{ price: item.price.id, quantity: item.quantity ?? 1 }], start_date: current.start_date, end_date: current.end_date },
      { items: [{ price, quantity: item.quantity ?? 1 }], duration: { interval: STRIPE_INTERVAL[interval], interval_count: 1 } }
    ]
  });
}

export async function resumeSubscription(subscriptionId: string): Promise<void> {
  await stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: false });
}
