import { z } from 'zod';

export const CREDITS_ENTITLEMENT = 'credits';

const STRIPE_STORE = 'STRIPE';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFUND_REASON = 'CUSTOMER_SUPPORT';
const TRIAL_PERIOD = 'TRIAL';

export const TRIAL_CREDITS = 300;

export const STORE_PLAN_CREDITS: Readonly<Record<string, number>> = {
  'app.feega.mobile.credits.s.monthly': 1300,
  'app.feega.mobile.credits.m.monthly': 3250,
  'app.feega.mobile.credits.l.monthly': 6500
};

export enum StoreOutcome {
  Granted = 'granted',
  Revoked = 'revoked',
  Duplicate = 'duplicate',
  TrialUsed = 'trial_used',
  Ignored = 'ignored',
  Invalid = 'invalid'
}

export enum GrantResult {
  Saved = 'saved',
  AlreadySaved = 'already_saved',
  UnknownOrg = 'unknown_org',
  TrialUsed = 'trial_used'
}

export type StoreCreditsPort = {
  grantTrial: (grant: { orgId: string; credits: number; transactionId: string; periodEnd: Date }) => Promise<GrantResult>;
  grant: (grant: { orgId: string; credits: number; transactionId: string; periodEnd: Date; purchasedAt: Date }) => Promise<GrantResult>;
  revoke: (transactionId: string) => Promise<number>;
};

enum EventType {
  InitialPurchase = 'INITIAL_PURCHASE',
  Renewal = 'RENEWAL',
  Cancellation = 'CANCELLATION'
}

const eventSchema = z.object({
  event: z
    .object({
      type: z.string().min(1),
      store: z.string().optional(),
      app_user_id: z.string().optional(),
      product_id: z.string().optional(),
      transaction_id: z.string().optional(),
      cancel_reason: z.string().optional(),
      expiration_at_ms: z.number().nullish(),
      purchased_at_ms: z.number().nullish(),
      period_type: z.string().optional(),
      entitlement_ids: z.array(z.string()).nullish()
    })
    .passthrough()
});

type Event = z.infer<typeof eventSchema>['event'];

const grantsCredits = (event: Event): boolean => !event.entitlement_ids || event.entitlement_ids.includes(CREDITS_ENTITLEMENT);

const OUTCOME_OF_GRANT: Record<GrantResult, StoreOutcome> = {
  [GrantResult.Saved]: StoreOutcome.Granted,
  [GrantResult.AlreadySaved]: StoreOutcome.Duplicate,
  [GrantResult.UnknownOrg]: StoreOutcome.Ignored,
  [GrantResult.TrialUsed]: StoreOutcome.TrialUsed
};

async function granted(port: StoreCreditsPort, event: Event): Promise<StoreOutcome> {
  const credits = STORE_PLAN_CREDITS[event.product_id ?? ''];
  const orgId = event.app_user_id;
  if (!credits || !orgId || !UUID.test(orgId) || !event.transaction_id || !event.expiration_at_ms) {
    return StoreOutcome.Ignored;
  }

  const periodEnd = new Date(event.expiration_at_ms);
  if (periodEnd.getTime() <= Date.now()) {
    return StoreOutcome.Ignored;
  }

  if (event.period_type === TRIAL_PERIOD) {
    return OUTCOME_OF_GRANT[await port.grantTrial({ orgId, credits: Math.min(TRIAL_CREDITS, credits), transactionId: event.transaction_id, periodEnd })];
  }

  return OUTCOME_OF_GRANT[await port.grant({ orgId, credits, transactionId: event.transaction_id, periodEnd, purchasedAt: new Date(event.purchased_at_ms ?? Date.now()) })];
}

async function cancelled(port: StoreCreditsPort, event: Event): Promise<StoreOutcome> {
  if (event.cancel_reason !== REFUND_REASON || !event.transaction_id) {
    return StoreOutcome.Ignored;
  }

  return (await port.revoke(event.transaction_id)) > 0 ? StoreOutcome.Revoked : StoreOutcome.Ignored;
}

const HANDLERS: Record<EventType, (port: StoreCreditsPort, event: Event) => Promise<StoreOutcome>> = {
  [EventType.InitialPurchase]: granted,
  [EventType.Renewal]: granted,
  [EventType.Cancellation]: cancelled
};

const isHandled = (type: string): type is EventType => type in HANDLERS;

export async function applyStoreEvent(port: StoreCreditsPort, payload: unknown): Promise<StoreOutcome> {
  const parsed = eventSchema.safeParse(payload);
  if (!parsed.success) {
    return StoreOutcome.Invalid;
  }

  const { event } = parsed.data;
  if (event.store === STRIPE_STORE || !grantsCredits(event) || !isHandled(event.type)) {
    return StoreOutcome.Ignored;
  }

  return HANDLERS[event.type](port, event);
}
