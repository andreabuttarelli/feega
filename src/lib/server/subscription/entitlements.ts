import { SubscriptionState } from '$lib/subscription';
import { TRIAL_DAYS } from '../../../../packages/pricing/src/trial';

export { SubscriptionState, TRIAL_DAYS };

export enum StripeStatus {
  Trialing = 'trialing',
  Active = 'active',
  PastDue = 'past_due',
  Unpaid = 'unpaid',
  Canceled = 'canceled',
  Incomplete = 'incomplete',
  IncompleteExpired = 'incomplete_expired',
  Paused = 'paused'
}

export type SubscriptionFacts = {
  status: string;
  editors: number;
  trialEndsAt: string | null;
  endsAt: string | null;
  periodEndsAt: string | null;
  paymentFailedAt: string | null;
};

export type Entitlements = {
  state: SubscriptionState;
  paidFeatures: boolean;
  editorsAllowed: number;
  trialDaysLeft: number | null;
  graceEndsAt: string | null;
  endsAt: string | null;
};

type Inputs = { facts: SubscriptionFacts | null; freeWindowOpen: boolean; nowMs: number };

export const PAST_DUE_GRACE_DAYS = 7;
export const FREE_EDITORS = 1;

const MS_PER_DAY = 86_400_000;

const STATE_OF_STATUS: Record<string, SubscriptionState> = {
  [StripeStatus.Trialing]: SubscriptionState.Trial,
  [StripeStatus.Active]: SubscriptionState.Active,
  [StripeStatus.PastDue]: SubscriptionState.PastDue,
  [StripeStatus.Unpaid]: SubscriptionState.Locked,
  [StripeStatus.Incomplete]: SubscriptionState.Locked,
  [StripeStatus.Paused]: SubscriptionState.Locked,
  [StripeStatus.Canceled]: SubscriptionState.Canceled,
  [StripeStatus.IncompleteExpired]: SubscriptionState.Canceled
};

const PAID_STATES: ReadonlySet<SubscriptionState> = new Set([SubscriptionState.Trial, SubscriptionState.Active, SubscriptionState.PastDue]);

const dayCount = (untilMs: number, nowMs: number): number => Math.max(0, Math.ceil((untilMs - nowMs) / MS_PER_DAY));

const msOf = (iso: string | null): number | null => (iso ? Date.parse(iso) : null);

type PaymentFacts = Pick<SubscriptionFacts, 'status' | 'paymentFailedAt'>;

function graceEndMs(facts: PaymentFacts): number | null {
  const failed = msOf(facts.paymentFailedAt);

  return failed === null ? null : failed + PAST_DUE_GRACE_DAYS * MS_PER_DAY;
}

function stateOf(facts: PaymentFacts, nowMs: number): SubscriptionState {
  const state = STATE_OF_STATUS[facts.status] ?? SubscriptionState.Locked;
  const graceEnd = graceEndMs(facts);

  return state === SubscriptionState.PastDue && graceEnd !== null && nowMs >= graceEnd ? SubscriptionState.Locked : state;
}

export function grantsPaid(facts: PaymentFacts, nowMs: number): boolean {
  return PAID_STATES.has(stateOf(facts, nowMs));
}

function unsubscribed(freeWindowOpen: boolean): Entitlements {
  return {
    state: SubscriptionState.Free,
    paidFeatures: freeWindowOpen,
    editorsAllowed: freeWindowOpen ? Infinity : FREE_EDITORS,
    trialDaysLeft: null,
    graceEndsAt: null,
    endsAt: null
  };
}

export function entitlementsOf({ facts, freeWindowOpen, nowMs }: Inputs): Entitlements {
  if (!facts) {
    return unsubscribed(freeWindowOpen);
  }

  const state = stateOf(facts, nowMs);
  const paidFeatures = PAID_STATES.has(state);
  const trialEnd = msOf(facts.trialEndsAt);
  const graceEnd = graceEndMs(facts);

  return {
    state,
    paidFeatures,
    editorsAllowed: paidFeatures ? facts.editors : FREE_EDITORS,
    trialDaysLeft: state === SubscriptionState.Trial && trialEnd !== null ? dayCount(trialEnd, nowMs) : null,
    graceEndsAt: state === SubscriptionState.PastDue && graceEnd !== null ? new Date(graceEnd).toISOString() : null,
    endsAt: facts.endsAt
  };
}
