import type Stripe from 'stripe';
import { StripeStatus } from './entitlements';

const APP_TAG = 'feega';
const FIRST_ATTEMPT = 1;

export enum WebhookOutcome {
  Handled = 'handled',
  Ignored = 'ignored',
  Duplicate = 'duplicate'
}

export enum OwnerNotice {
  PaymentFailed = 'payment_failed',
  TrialEnding = 'trial_ending'
}

export type WebhookStore = {
  claim: (eventId: string, type: string, orgId: string | null) => Promise<boolean>;
  release: (eventId: string) => Promise<void>;
};

export type WebhookEffects = {
  link: (orgId: string, subscriptionId: string) => Promise<void>;
  unlink: (orgId: string, subscriptionId: string) => Promise<void>;
  syncSeats: (orgId: string) => Promise<void>;
  tellOwner: (orgId: string, notice: OwnerNotice) => Promise<void>;
};

export type WebhookDeps = { store: WebhookStore; effects: WebhookEffects };

type Tagged = { metadata?: Record<string, string> | null } | null | undefined;

type Handler = (orgId: string, object: Record<string, unknown>, effects: WebhookEffects) => Promise<void>;

const feegaOrg = (tagged: Tagged): string | null => (tagged?.metadata?.app === APP_TAG && tagged.metadata.org_id ? tagged.metadata.org_id : null);

function invoiceOrg(invoice: Stripe.Invoice): string | null {
  return feegaOrg(invoice.parent?.subscription_details) ?? feegaOrg(invoice);
}

const ORG_OF: Record<string, (object: never) => string | null> = {
  'customer.subscription.created': feegaOrg,
  'customer.subscription.updated': feegaOrg,
  'customer.subscription.deleted': feegaOrg,
  'customer.subscription.trial_will_end': feegaOrg,
  'invoice.paid': invoiceOrg,
  'invoice.payment_failed': invoiceOrg
};

const ENDED: ReadonlySet<string> = new Set([StripeStatus.Canceled, StripeStatus.IncompleteExpired]);

const subscriptionChanged: Handler = async (orgId, object, effects) => {
  const sub = object as unknown as Stripe.Subscription;
  if (ENDED.has(sub.status)) {
    await effects.unlink(orgId, sub.id);
    return;
  }

  await effects.link(orgId, sub.id);
  await effects.syncSeats(orgId);
};

const subscriptionDeleted: Handler = async (orgId, object, effects) => {
  await effects.unlink(orgId, (object as unknown as Stripe.Subscription).id);
};

const invoicePaid: Handler = async (orgId, _object, effects) => {
  await effects.syncSeats(orgId);
};

const paymentFailed: Handler = async (orgId, object, effects) => {
  if ((object as unknown as Stripe.Invoice).attempt_count <= FIRST_ATTEMPT) {
    await effects.tellOwner(orgId, OwnerNotice.PaymentFailed);
  }
};

const trialEnding: Handler = async (orgId, _object, effects) => {
  await effects.tellOwner(orgId, OwnerNotice.TrialEnding);
};

const HANDLERS: Partial<Record<string, Handler>> = {
  'customer.subscription.created': subscriptionChanged,
  'customer.subscription.updated': subscriptionChanged,
  'customer.subscription.deleted': subscriptionDeleted,
  'customer.subscription.trial_will_end': trialEnding,
  'invoice.paid': invoicePaid,
  'invoice.payment_failed': paymentFailed
};

export async function handleStripeEvent(event: Stripe.Event, { store, effects }: WebhookDeps): Promise<WebhookOutcome> {
  const handler = HANDLERS[event.type];
  const object = event.data.object as unknown as Record<string, unknown>;
  const orgId = handler ? ORG_OF[event.type](object as never) : null;
  if (!handler || !orgId) {
    return WebhookOutcome.Ignored;
  }

  if (!(await store.claim(event.id, event.type, orgId))) {
    return WebhookOutcome.Duplicate;
  }

  try {
    await handler(orgId, object, effects);
  } catch (e) {
    await store.release(event.id);
    throw e;
  }

  return WebhookOutcome.Handled;
}
