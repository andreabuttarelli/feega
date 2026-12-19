import type Stripe from 'stripe';
import { StripeStatus, type SubscriptionFacts } from './entitlements';

const MS_PER_SECOND = 1000;

const isoOf = (seconds: number | null | undefined): string | null => (seconds ? new Date(seconds * MS_PER_SECOND).toISOString() : null);

function failedAt(sub: Stripe.Subscription): string | null {
  const invoice = sub.latest_invoice;
  if (sub.status !== StripeStatus.PastDue || !invoice || typeof invoice === 'string') {
    return null;
  }

  return isoOf(invoice.status_transitions?.finalized_at ?? invoice.created);
}

export function factsOf(sub: Stripe.Subscription): SubscriptionFacts {
  const items = sub.items.data;
  const periodEnd = items[0]?.current_period_end;
  const endsAt = sub.cancel_at ?? (sub.cancel_at_period_end ? periodEnd : null);

  return {
    status: sub.status,
    editors: items.reduce((total, item) => total + (item.quantity ?? 1), 0),
    trialEndsAt: isoOf(sub.trial_end),
    endsAt: isoOf(endsAt),
    periodEndsAt: isoOf(periodEnd),
    paymentFailedAt: failedAt(sub)
  };
}
