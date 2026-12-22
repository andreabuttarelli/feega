import { AddOnKind, planForLookupKey, type AddOnPlan } from '$lib/credit-plans';
import { currencyOf, type Currency } from '../../../../packages/pricing/src/currency';

export type AddOnRow = {
  org_id: string;
  kind: AddOnKind;
  id: string;
  customer_id: string;
  status: string;
  item_id: string | null;
  price_id: string | null;
  price_lookup_key: string | null;
  currency: string | null;
  billing_interval: string | null;
  item_quantity: number;
  cancel_at: string | null;
  cancel_at_period_end: boolean | null;
  period_end: string | null;
  payment_failed_at: string | null;
  schedule_id: string | null;
  pending_price_id: string | null;
  pending_lookup_key: string | null;
  synced_at: string;
};

export type AddOnStore = {
  ofOrg: (orgId: string, kind: AddOnKind) => Promise<AddOnRow | null>;
  all: (kind: AddOnKind) => Promise<AddOnRow[]>;
};

export enum AddOnState {
  Active = 'active',
  Ending = 'ending',
  PastDue = 'past_due'
}

export type AddOnView = {
  id: string;
  customerId: string;
  itemId: string;
  plan: AddOnPlan | null;
  pendingPlan: AddOnPlan | null;
  currency: Currency | null;
  state: AddOnState;
  renewsAt: string | null;
  endsAt: string | null;
  scheduleId: string | null;
  paymentFailedAt: string | null;
};

const LIVE_STATUSES: ReadonlySet<string> = new Set(['active', 'trialing']);

const isoOf = (timestamp: string | null): string | null => (timestamp ? new Date(timestamp).toISOString() : null);

function stateOf(row: AddOnRow): AddOnState {
  if (!LIVE_STATUSES.has(row.status)) {
    return AddOnState.PastDue;
  }

  return row.cancel_at_period_end || row.cancel_at ? AddOnState.Ending : AddOnState.Active;
}

export function addOnView(row: AddOnRow | null): AddOnView | null {
  if (!row) {
    return null;
  }

  const renewsAt = isoOf(row.period_end);

  return {
    id: row.id,
    customerId: row.customer_id,
    itemId: row.item_id ?? '',
    plan: planForLookupKey(row.price_lookup_key) ?? null,
    pendingPlan: planForLookupKey(row.pending_lookup_key) ?? null,
    currency: currencyOf(row.currency),
    state: stateOf(row),
    renewsAt,
    endsAt: isoOf(row.cancel_at) ?? (row.cancel_at_period_end ? renewsAt : null),
    scheduleId: row.schedule_id,
    paymentFailedAt: isoOf(row.payment_failed_at)
  };
}
