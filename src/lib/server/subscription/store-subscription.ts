import { z } from 'zod';
import { StripeStatus, type SubscriptionFacts } from './entitlements';

export const PRO_ENTITLEMENT = 'pro';

const STRIPE_STORE = 'STRIPE';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRIAL_PERIOD = 'TRIAL';
const SEATS_PER_STORE_SUBSCRIPTION = 1;

export type StoreSubscriptionRow = {
  org_id: string;
  store: string;
  product_id: string;
  original_transaction_id: string;
  status: string;
  period_type: string;
  expires_at: string | null;
  cancel_at_period_end: boolean;
  billing_issue_at: string | null;
  last_event_id: string;
  last_event_at_ms: number;
};

export enum PutResult {
  Saved = 'saved',
  UnknownOrg = 'unknown_org'
}

export type StoreSubscriptionPort = {
  get: (orgId: string) => Promise<StoreSubscriptionRow | null>;
  put: (row: StoreSubscriptionRow) => Promise<PutResult>;
  remove: (orgId: string) => Promise<void>;
};

export enum WebhookOutcome {
  Applied = 'applied',
  Duplicate = 'duplicate',
  Ignored = 'ignored',
  Invalid = 'invalid'
}

enum EventType {
  InitialPurchase = 'INITIAL_PURCHASE',
  Renewal = 'RENEWAL',
  ProductChange = 'PRODUCT_CHANGE',
  Extended = 'SUBSCRIPTION_EXTENDED',
  Cancellation = 'CANCELLATION',
  Uncancellation = 'UNCANCELLATION',
  BillingIssue = 'BILLING_ISSUE',
  Expiration = 'EXPIRATION',
  Transfer = 'TRANSFER'
}

const eventSchema = z.object({
  event: z
    .object({
      id: z.string().min(1),
      type: z.string().min(1),
      event_timestamp_ms: z.number(),
      store: z.string().optional(),
      app_user_id: z.string().optional(),
      product_id: z.string().optional(),
      original_transaction_id: z.string().optional(),
      period_type: z.string().optional(),
      expiration_at_ms: z.number().nullish(),
      entitlement_ids: z.array(z.string()).nullish(),
      transferred_from: z.array(z.string()).optional(),
      transferred_to: z.array(z.string()).optional()
    })
    .passthrough()
});

type Event = z.infer<typeof eventSchema>['event'];

type Draft = Omit<StoreSubscriptionRow, 'org_id' | 'last_event_id' | 'last_event_at_ms'>;

const isoOf = (ms: number | null | undefined): string | null => (ms == null ? null : new Date(ms).toISOString());

const draftOf = ({ org_id: _org, last_event_id: _id, last_event_at_ms: _at, ...draft }: StoreSubscriptionRow): Draft => draft;

function opened(event: Event): Draft {
  return {
    store: event.store ?? '',
    product_id: event.product_id ?? '',
    original_transaction_id: event.original_transaction_id ?? '',
    status: event.period_type === TRIAL_PERIOD ? StripeStatus.Trialing : StripeStatus.Active,
    period_type: event.period_type ?? '',
    expires_at: isoOf(event.expiration_at_ms),
    cancel_at_period_end: false,
    billing_issue_at: null
  };
}

const renewed = (base: Draft, event: Event): Draft => ({ ...opened(event), store: base.store || event.store || '', original_transaction_id: base.original_transaction_id || event.original_transaction_id || '' });

const cancelled = (base: Draft, event: Event): Draft => {
  const endedNow = event.expiration_at_ms != null && event.expiration_at_ms <= event.event_timestamp_ms;

  return endedNow ? { ...base, status: StripeStatus.Canceled, expires_at: isoOf(event.expiration_at_ms) } : { ...base, cancel_at_period_end: true };
};

const TRANSITIONS: Record<Exclude<EventType, EventType.Transfer>, (base: Draft, event: Event) => Draft> = {
  [EventType.InitialPurchase]: (_base, event) => opened(event),
  [EventType.Renewal]: renewed,
  [EventType.ProductChange]: (base, event) => ({ ...renewed(base, event), product_id: event.product_id ?? base.product_id }),
  [EventType.Extended]: (base, event) => ({ ...base, expires_at: isoOf(event.expiration_at_ms) ?? base.expires_at }),
  [EventType.Cancellation]: cancelled,
  [EventType.Uncancellation]: (base) => ({ ...base, cancel_at_period_end: false }),
  [EventType.BillingIssue]: (base, event) => ({ ...base, status: StripeStatus.PastDue, billing_issue_at: isoOf(event.event_timestamp_ms) }),
  [EventType.Expiration]: (base, event) => ({ ...base, status: StripeStatus.Canceled, expires_at: isoOf(event.expiration_at_ms) ?? base.expires_at })
};

const NEEDS_EXISTING: ReadonlySet<string> = new Set([EventType.Extended, EventType.Cancellation, EventType.Uncancellation, EventType.BillingIssue, EventType.Expiration]);

const isTransition = (type: string): type is keyof typeof TRANSITIONS => type in TRANSITIONS;

const stamped = (orgId: string, draft: Draft, event: Event): StoreSubscriptionRow => ({ org_id: orgId, ...draft, last_event_id: event.id, last_event_at_ms: event.event_timestamp_ms });

const isStale = (previous: StoreSubscriptionRow | null, event: Event): boolean =>
  !!previous && (event.event_timestamp_ms < previous.last_event_at_ms || (event.event_timestamp_ms === previous.last_event_at_ms && event.id === previous.last_event_id));

const outcomeOfPut = (result: PutResult): WebhookOutcome => (result === PutResult.Saved ? WebhookOutcome.Applied : WebhookOutcome.Ignored);

const grantsPro = (event: Event): boolean => !event.entitlement_ids || event.entitlement_ids.includes(PRO_ENTITLEMENT);

async function applyTransfer(port: StoreSubscriptionPort, event: Event): Promise<WebhookOutcome> {
  const recipients = (event.transferred_to ?? []).filter((id) => UUID.test(id));
  const [recipient] = recipients;
  if (!recipient) {
    return WebhookOutcome.Ignored;
  }

  for (const donor of (event.transferred_from ?? []).filter((id) => UUID.test(id))) {
    const held = await port.get(donor);
    if (!held) {
      continue;
    }

    await port.remove(donor);

    return outcomeOfPut(await port.put({ ...held, org_id: recipient, last_event_id: event.id, last_event_at_ms: event.event_timestamp_ms }));
  }

  return WebhookOutcome.Ignored;
}

async function applyTransition(port: StoreSubscriptionPort, event: Event, orgId: string): Promise<WebhookOutcome> {
  const previous = await port.get(orgId);
  if (isStale(previous, event)) {
    return WebhookOutcome.Duplicate;
  }

  if (!previous && NEEDS_EXISTING.has(event.type)) {
    return WebhookOutcome.Ignored;
  }

  if (previous && event.original_transaction_id && previous.original_transaction_id && event.original_transaction_id !== previous.original_transaction_id && event.type === EventType.Expiration) {
    return WebhookOutcome.Ignored;
  }

  const next = TRANSITIONS[event.type as keyof typeof TRANSITIONS](previous ? draftOf(previous) : opened(event), event);

  return outcomeOfPut(await port.put(stamped(orgId, next, event)));
}

export async function applyStoreEvent(port: StoreSubscriptionPort, payload: unknown): Promise<WebhookOutcome> {
  const parsed = eventSchema.safeParse(payload);
  if (!parsed.success) {
    return WebhookOutcome.Invalid;
  }

  const { event } = parsed.data;
  if (event.store === STRIPE_STORE || !grantsPro(event)) {
    return WebhookOutcome.Ignored;
  }

  if (event.type === EventType.Transfer) {
    return applyTransfer(port, event);
  }

  if (!isTransition(event.type) || !event.app_user_id || !UUID.test(event.app_user_id)) {
    return WebhookOutcome.Ignored;
  }

  return applyTransition(port, event, event.app_user_id);
}

const LAPSED_STATUSES: ReadonlySet<string> = new Set([StripeStatus.Active, StripeStatus.Trialing]);

export function storeFactsOf(row: StoreSubscriptionRow, nowMs: number): SubscriptionFacts {
  const expiresMs = row.expires_at ? Date.parse(row.expires_at) : null;
  const passed = expiresMs !== null && expiresMs <= nowMs && LAPSED_STATUSES.has(row.status);

  return {
    status: passed ? StripeStatus.Canceled : row.status,
    editors: SEATS_PER_STORE_SUBSCRIPTION,
    trialEndsAt: row.status === StripeStatus.Trialing ? row.expires_at : null,
    endsAt: row.cancel_at_period_end ? row.expires_at : null,
    periodEndsAt: row.expires_at,
    paymentFailedAt: row.billing_issue_at
  };
}
