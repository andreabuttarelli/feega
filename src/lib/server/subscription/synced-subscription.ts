import { CloudInterval } from '$lib/cloud-pricing';
import { PLAN } from '$lib/credit-ladder';
import { currencyOf, type Currency } from '../../../../packages/pricing/src/currency';
import { allCloudPriceIds, intervalOfPriceId } from '$lib/server/cloud-price-env';
import { grantsPaid, type SubscriptionFacts } from './entitlements';

export type SubscriptionRow = {
  org_id: string;
  id: string;
  customer_id: string;
  status: string;
  item_id: string | null;
  price_id: string | null;
  price_lookup_key: string | null;
  currency: string | null;
  billing_interval: string | null;
  item_quantity: number;
  editors: number;
  trial_end: string | null;
  cancel_at: string | null;
  cancel_at_period_end: boolean | null;
  period_end: string | null;
  payment_failed_at: string | null;
  schedule_id: string | null;
  pending_price_id: string | null;
  synced_at: string;
};

export type SubscriptionStore = { ofOrg: (orgId: string) => Promise<SubscriptionRow | null> };

export type SubscriptionView = {
  id: string;
  customerId: string;
  itemId: string;
  priceId: string;
  quantity: number;
  currency: Currency | null;
  interval: CloudInterval | null;
  pendingInterval: CloudInterval | null;
  scheduleId: string | null;
  facts: SubscriptionFacts;
};

export enum SeatProration {
  None = 'none',
  Invoice = 'always_invoice'
}

export type SeatSubscription = {
  itemId: string;
  currency: Currency | null;
  quantity: number;
  perEditor: boolean;
  status: string;
  paid: boolean;
  endsAt: string | null;
  periodEnd: string | null;
  interval: CloudInterval | null;
};

const INTERVAL_OF_STRIPE: Record<string, CloudInterval> = { month: CloudInterval.Monthly, year: CloudInterval.Annual };

const isoOf = (timestamp: string | null): string | null => (timestamp ? new Date(timestamp).toISOString() : null);

const intervalOf = (row: SubscriptionRow): CloudInterval | null => (row.price_id ? intervalOfPriceId(row.price_id) : null) ?? INTERVAL_OF_STRIPE[row.billing_interval ?? ''] ?? null;

const isPerEditor = (row: SubscriptionRow): boolean => row.price_lookup_key === PLAN.lookupKey || (!!row.price_id && allCloudPriceIds().includes(row.price_id));

export function factsOf(row: SubscriptionRow): SubscriptionFacts {
  const periodEnd = isoOf(row.period_end);

  return {
    status: row.status,
    editors: row.editors,
    trialEndsAt: isoOf(row.trial_end),
    endsAt: isoOf(row.cancel_at) ?? (row.cancel_at_period_end ? periodEnd : null),
    periodEndsAt: periodEnd,
    paymentFailedAt: isoOf(row.payment_failed_at)
  };
}

export function subscriptionView(row: SubscriptionRow): SubscriptionView {
  return {
    id: row.id,
    customerId: row.customer_id,
    itemId: row.item_id ?? '',
    priceId: row.price_id ?? '',
    quantity: row.item_quantity,
    currency: currencyOf(row.currency),
    interval: intervalOf(row),
    pendingInterval: row.pending_price_id ? intervalOfPriceId(row.pending_price_id) : null,
    scheduleId: row.schedule_id,
    facts: factsOf(row)
  };
}

export function seatSubscriptionOf(row: SubscriptionRow, nowMs: number): SeatSubscription {
  return {
    itemId: row.item_id ?? '',
    currency: currencyOf(row.currency),
    quantity: row.item_quantity,
    perEditor: isPerEditor(row),
    interval: intervalOf(row),
    status: row.status,
    paid: grantsPaid(factsOf(row), nowMs),
    endsAt: isoOf(row.cancel_at),
    periodEnd: isoOf(row.period_end)
  };
}

const CLOUD_STATUSES: ReadonlySet<string> = new Set(['active', 'trialing']);

export function cloudSubscriptionActive(row: SubscriptionRow, cloudPriceIds: string[]): boolean {
  return CLOUD_STATUSES.has(row.status) && !!row.price_id && cloudPriceIds.includes(row.price_id);
}

export function cloudSeatsOf(row: SubscriptionRow | null, cloudPriceIds: string[], nowMs: number): number {
  const paidCloud = !!row && !!row.price_id && cloudPriceIds.includes(row.price_id) && grantsPaid(factsOf(row), nowMs);

  return paidCloud ? row.item_quantity : 0;
}

export async function readSubscription(store: SubscriptionStore, orgId: string): Promise<SubscriptionView | null> {
  const row = await store.ofOrg(orgId);

  return row ? subscriptionView(row) : null;
}
