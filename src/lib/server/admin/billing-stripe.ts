import type { BillingRaw, BillingSource, EndReason, SubscriptionRaw, SubscriptionStatus } from './billing-metrics';

type Lister = { list: (params: Record<string, unknown>) => { autoPagingToArray: (options: { limit: number }) => Promise<unknown[]> } };

export type StripeReader = { subscriptions: Lister; invoices: Lister; charges: Lister; refunds: Lister };

type StripePrice = { unit_amount: number | null; currency: string; nickname: string | null; lookup_key: string | null; recurring: { interval: string; interval_count: number } | null };
type StripeSubscription = {
  id: string;
  status: string;
  created: number;
  trial_end: number | null;
  ended_at: number | null;
  cancellation_details: { reason: string | null } | null;
  items: { data: { quantity?: number | null; price: StripePrice }[] };
};
type StripeInvoice = { amount_paid: number; created: number; status_transitions?: { paid_at?: number | null } };
type StripeCharge = { status: string; amount: number; created: number };
type StripeRefund = { amount: number; created: number };

const MAX_ROWS = 5000;
const CACHE_MS = 5 * 60_000;
const MONTHS_PER_YEAR = 12;
const WEEKS_PER_MONTH = 52 / 12;
const DAYS_PER_MONTH = 30;
const DEFAULT_CURRENCY = 'eur';
const UNNAMED_PLAN = 'Plan';

const STATUSES: Record<string, SubscriptionStatus> = { active: 'active', trialing: 'trialing', past_due: 'past_due', canceled: 'canceled' };

const END_REASONS: Record<string, EndReason> = { payment_failed: 'payment_failed', cancellation_requested: 'requested' };

const PER_MONTH: Record<string, number> = {
  month: 1,
  year: 1 / MONTHS_PER_YEAR,
  week: WEEKS_PER_MONTH,
  day: DAYS_PER_MONTH
};

function monthlyCents(subscription: StripeSubscription) {
  return Math.round(
    subscription.items.data.reduce((sum, { quantity, price }) => {
      const interval = price.recurring;
      const perMonth = interval ? (PER_MONTH[interval.interval] ?? 0) / interval.interval_count : 0;
      return sum + (price.unit_amount ?? 0) * (quantity ?? 1) * perMonth;
    }, 0)
  );
}

function subscriptionOf(subscription: StripeSubscription): SubscriptionRaw {
  const price = subscription.items.data[0]?.price;
  const reason = subscription.cancellation_details?.reason;

  return {
    id: subscription.id,
    plan: price?.nickname ?? price?.lookup_key ?? UNNAMED_PLAN,
    monthlyCents: monthlyCents(subscription),
    status: STATUSES[subscription.status] ?? 'other',
    createdAt: subscription.created,
    trialEnd: subscription.trial_end,
    endedAt: subscription.ended_at,
    endReason: subscription.ended_at === null ? null : (END_REASONS[reason ?? ''] ?? 'other')
  };
}

const all = <T>(lister: Lister, params: Record<string, unknown>) => lister.list({ limit: 100, ...params }).autoPagingToArray({ limit: MAX_ROWS }) as Promise<T[]>;

async function read(client: StripeReader): Promise<BillingRaw> {
  const [subscriptions, invoices, charges, refunds] = await Promise.all([
    all<StripeSubscription>(client.subscriptions, { status: 'all' }),
    all<StripeInvoice>(client.invoices, { status: 'paid' }),
    all<StripeCharge>(client.charges, {}),
    all<StripeRefund>(client.refunds, {})
  ]);

  return {
    currency: subscriptions[0]?.items.data[0]?.price.currency ?? DEFAULT_CURRENCY,
    subscriptions: subscriptions.map(subscriptionOf),
    paidInvoices: invoices.map((invoice) => ({ paidAt: invoice.status_transitions?.paid_at ?? invoice.created, amountCents: invoice.amount_paid })),
    failedPayments: charges.filter((charge) => charge.status === 'failed').map((charge) => ({ at: charge.created, amountCents: charge.amount })),
    refunds: refunds.map((refund) => ({ at: refund.created, amountCents: refund.amount }))
  };
}

export function stripeBilling(client: StripeReader, clock: () => number = Date.now): BillingSource {
  let cached: { at: number; value: Promise<BillingRaw> } | null = null;

  return {
    snapshot: () => {
      if (!cached || clock() - cached.at > CACHE_MS) {
        const value = read(client);
        value.catch(() => {
          cached = null;
        });
        cached = { at: clock(), value };
      }

      return cached.value;
    }
  };
}
