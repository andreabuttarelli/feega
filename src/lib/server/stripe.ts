import { env } from '$env/dynamic/private';
import Stripe from 'stripe';
import { createAdminClient } from './supabase-admin';
import { PLAN, PLAN_CURRENCY } from '$lib/credit-ladder';
import { isAddOnLookupKey } from '$lib/credit-plans';
import { CloudInterval, type CloudIntervalName } from '$lib/cloud-pricing';
import { Currency, currencyOf } from '../../../packages/pricing/src/currency';
import { cloudPriceFor } from './cloud-price-env';
import type { SeatProration } from './subscription/synced-subscription';
import { formatCredits } from '$lib/components/credit-amount-format';

let client: Stripe | null = null;

function apiEndpoint(): Stripe.StripeConfig {
  if (!env.STRIPE_API_URL) {
    return {};
  }

  const url = new URL(env.STRIPE_API_URL);

  return { host: url.hostname, port: url.port, protocol: url.protocol.replace(':', '') as 'http' | 'https' };
}

export function stripe(): Stripe {
  if (!client) {
    if (!env.STRIPE_SECRET_KEY) throw new Error('STRIPE_SECRET_KEY is not set');
    client = new Stripe(env.STRIPE_SECRET_KEY, apiEndpoint());
  }
  return client;
}

const APP_TAG = 'feega';
const CENTS_PER_UNIT = 100;

let planPriceId: Promise<string | undefined> | null = null;

async function fetchPlanPriceId(): Promise<string | undefined> {
  const { data } = await stripe().prices.list({ lookup_keys: [PLAN.lookupKey], active: true, limit: 1 });

  return data.find((price) => price.currency === PLAN_CURRENCY && price.unit_amount === PLAN.price * CENTS_PER_UNIT)?.id;
}

export function cloudPriceId(interval: CloudIntervalName, currency: Currency = Currency.Eur): string | undefined {
  return cloudPriceFor(currency, interval as CloudInterval);
}

export async function subscriptionPriceId(): Promise<string | undefined> {
  planPriceId ??= fetchPlanPriceId().catch((e) => {
    planPriceId = null;
    throw e;
  });
  return planPriceId;
}

export async function setSeatQuantity(subscriptionId: string, itemId: string, quantity: number, proration: SeatProration): Promise<void> {
  await stripe().subscriptions.update(subscriptionId, { items: [{ id: itemId, quantity }], proration_behavior: proration });
}

/**
 * Billing is org-level (CLAUDE.md: `orgs.stripe_customer_id`, not a brand column) — every brand
 * under the org checks out against the same customer. Written with the service role: this id is a join
 * key another org's session must never set.
 */
async function fillMissingEmail(customerId: string, email: string | undefined): Promise<void> {
  if (!email) {
    return;
  }

  const customer = await stripe().customers.retrieve(customerId);
  if (customer.deleted || customer.email) {
    return;
  }

  await stripe().customers.update(customerId, { email });
}

export async function customerCurrency(customerId: string): Promise<Currency | null> {
  const customer = await stripe().customers.retrieve(customerId);

  return customer.deleted ? null : currencyOf(customer.currency);
}

export async function ensureOrgCustomer(
  org: {
    id: string;
    name: string;
    stripe_customer_id: string | null;
  },
  email: string | undefined
): Promise<string> {
  if (org.stripe_customer_id) {
    await fillMissingEmail(org.stripe_customer_id, email);
    return org.stripe_customer_id;
  }

  const customer = await stripe().customers.create({
    email,
    name: org.name,
    metadata: { org_id: org.id, app: APP_TAG }
  });
  await createAdminClient().from('orgs').update({ stripe_customer_id: customer.id }).eq('id', org.id);

  return customer.id;
}

const AI_SERVICE_TAX_CODE = 'txcd_10105002';

const MANAGED_PAYMENTS = { enabled: true };

const TAX_EXCLUSIVE = 'exclusive';

const REVENUECAT_USER_KEY = 'app_user_id';

export async function createOneTimeCreditCheckout(opts: {
  customerId: string;
  orgId: string;
  price: number;
  credits: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripe().checkout.sessions.create({
    mode: 'payment',
    customer: opts.customerId,
    line_items: [
      {
        price_data: {
          currency: opts.currency,
          unit_amount: Math.round(opts.price * CENTS_PER_UNIT),
          product_data: { name: `${formatCredits(opts.credits)} Feega credits`, tax_code: AI_SERVICE_TAX_CODE },
          tax_behavior: TAX_EXCLUSIVE
        },
        quantity: 1
      }
    ],
    managed_payments: MANAGED_PAYMENTS,
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    metadata: { app: APP_TAG, org_id: opts.orgId, credits: String(opts.credits) }
  });
  if (!session.url) throw new Error('Stripe: no checkout URL');

  return session.url;
}

export async function createSubscriptionCheckout(opts: {
  customerId: string;
  orgId: string;
  priceId: string;
  credits: number;
  quantity: number;
  trialDays?: number;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription',
    customer: opts.customerId,
    line_items: [{ price: opts.priceId, quantity: opts.quantity }],
    billing_address_collection: 'required',
    allow_promotion_codes: true,
    managed_payments: MANAGED_PAYMENTS,
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
    client_reference_id: opts.orgId,
    subscription_data: {
      metadata: { app: APP_TAG, org_id: opts.orgId, [REVENUECAT_USER_KEY]: opts.orgId, credits: String(opts.credits) },
      ...(opts.trialDays ? { trial_period_days: opts.trialDays } : {})
    },
    metadata: { app: APP_TAG, org_id: opts.orgId, [REVENUECAT_USER_KEY]: opts.orgId }
  });
  if (!session.url) throw new Error('Stripe: no checkout URL');

  return session.url;
}

const SUBSCRIPTION_PAGE = 100;

const isAddOn = (subscription: Stripe.Subscription): boolean => subscription.items.data.some((item) => isAddOnLookupKey(item.price.lookup_key));

export async function hadSubscription(customerId: string): Promise<boolean> {
  const { data } = await stripe().subscriptions.list({ customer: customerId, status: 'all', limit: SUBSCRIPTION_PAGE });

  return data.some((subscription) => !isAddOn(subscription));
}

export async function createBillingPortalSession(opts: {
  customerId: string;
  returnUrl: string;
  flow?: 'payment_method';
}): Promise<string> {
  const configuration = env.STRIPE_PORTAL_CONFIGURATION;

  const session = await stripe().billingPortal.sessions.create({
    customer: opts.customerId,
    return_url: opts.returnUrl,
    ...(configuration ? { configuration } : {}),
    ...(opts.flow ? { flow_data: { type: 'payment_method_update' as const } } : {})
  });
  return session.url;
}

export async function applyRetentionCoupon(subscriptionId: string, coupon: string): Promise<void> {
  await stripe().subscriptions.update(subscriptionId, { discounts: [{ coupon }] });
}

export async function cancelSubscriptionAtPeriodEnd(
  subscriptionId: string,
  opts: { feedback?: string; comment?: string }
): Promise<{ endsAt: string | null }> {
  const sub = await stripe().subscriptions.update(subscriptionId, {
    cancel_at_period_end: true,
    cancellation_details: {
      feedback: opts.feedback as Stripe.SubscriptionUpdateParams.CancellationDetails.Feedback | undefined,
      comment: opts.comment || undefined
    }
  });
  return { endsAt: sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : null };
}

export async function resumeSubscription(subscriptionId: string): Promise<void> {
  await stripe().subscriptions.update(subscriptionId, { cancel_at_period_end: false });
}

/**
 * States that will never bill again on their own: Stripe has either ended the subscription or
 * given up collecting. `past_due` and `incomplete` stay out — those still recover on a retry, and
 * the owner can end them from the portal in one click.
 */
const SETTLED_STATUSES: ReadonlySet<Stripe.Subscription.Status> = new Set([
  'canceled',
  'incomplete_expired',
  'unpaid'
]);

/**
 * Blocks brand deletion while a subscription can still charge someone (deleteBrand maps
 * 'active_plan' to an explicit "cancel your plan first" error) instead of silently canceling it
 * as a side effect.
 *
 * Anything that cannot charge again lets the delete through, including the case the strict
 * `status === 'canceled'` check used to trap: an owner who just used "cancel plan" carries
 * `cancel_at_period_end` with the status still `active`, was told they had cancelled, and could
 * not delete their own brand until the period ran out. A subscription id Stripe no longer knows
 * is treated the same way — it bills nobody, and refusing on it made the brand undeletable
 * forever. Every other Stripe failure (network, auth) still refuses: failing open there would
 * delete a brand whose subscription is very much alive.
 */
export async function ensureSubscriptionCanceled(subscriptionId: string): Promise<void> {
  let sub: Stripe.Subscription;
  try {
    sub = await stripe().subscriptions.retrieve(subscriptionId);
  } catch (e) {
    if ((e as Stripe.errors.StripeError)?.code === 'resource_missing') return;
    throw e;
  }
  if (SETTLED_STATUSES.has(sub.status) || sub.cancel_at_period_end) return;
  throw new Error('active_plan');
}
