import type Stripe from 'stripe';
import { stripe } from '$lib/server/stripe';
import { CloudInterval } from '$lib/cloud-pricing';
import { cloudPriceFor } from '$lib/server/cloud-price-env';
import type { SubscriptionView } from './synced-subscription';

const CENTS_PER_UNIT = 100;

export type InvoicePreview = { subtotal: number; tax: number; total: number; currency: string; dueAt: string | null };

const STRIPE_INTERVAL = { [CloudInterval.Monthly]: 'month', [CloudInterval.Annual]: 'year' } as const;

const units = (cents: number): number => cents / CENTS_PER_UNIT;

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

export async function invoiceOnInterval(view: SubscriptionView, interval: CloudInterval): Promise<InvoicePreview> {
  const price = view.currency ? cloudPriceFor(view.currency, interval) : undefined;
  if (!price) {
    throw new Error('no_price');
  }

  const preview = await stripe().invoices.createPreview({
    customer: view.customerId,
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

  const schedule = await stripe().subscriptionSchedules.create({ from_subscription: view.id });
  const current = schedule.phases[0];

  await stripe().subscriptionSchedules.update(schedule.id, {
    end_behavior: 'release',
    phases: [
      { items: [{ price: view.priceId, quantity: view.quantity }], start_date: current.start_date, end_date: current.end_date },
      { items: [{ price, quantity: view.quantity }], duration: { interval: STRIPE_INTERVAL[interval], interval_count: 1 } }
    ]
  });
}

export async function resumeSubscription(subscriptionId: string): Promise<void> {
  await stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: false });
}
