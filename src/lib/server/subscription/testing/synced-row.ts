import type { SubscriptionRow } from '../synced-subscription';

export const syncedRow = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  org_id: 'org-1',
  id: 'sub_1',
  customer_id: 'cus_1',
  status: 'active',
  item_id: 'si_1',
  price_id: 'price_m',
  price_lookup_key: null,
  currency: 'eur',
  billing_interval: 'month',
  item_quantity: 1,
  editors: 1,
  trial_end: null,
  cancel_at: null,
  cancel_at_period_end: false,
  period_end: '2026-12-21T00:00:00+00:00',
  payment_failed_at: null,
  schedule_id: null,
  pending_price_id: null,
  synced_at: '2026-12-19T00:00:00+00:00',
  ...over
});
