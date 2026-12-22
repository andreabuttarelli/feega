import { withOrg } from '$lib/api/client';
import { sendJson, type Sent } from '$lib/dashboard/api';
import type { CloudIntervalName } from '$lib/cloud-pricing';
import { currencyOf, type Currency } from '../../../packages/pricing/src/currency';

export enum BillingLinkError {
  NotOwner = 'not_owner',
  NotConfigured = 'not_configured',
  AlreadySubscribed = 'already_subscribed',
  NoCustomer = 'no_customer',
  Unavailable = 'unavailable',
  CurrencyChanged = 'currency_changed'
}

export enum BillingBusy {
  Idle = 'idle',
  Checkout = 'checkout',
  Portal = 'portal',
  Change = 'change'
}

export type BillingLinkResult = { url: string; currency: Currency | null; error?: undefined } | { error: BillingLinkError; url?: undefined; currency?: undefined };

const CHECKOUT_API = '/api/v1/org/billing/checkout';
const PORTAL_API = '/api/v1/org/billing/portal';
const ONE_TIME_API = '/api/v1/org/billing/checkout/one-time';
const PLAN_API = '/api/v1/org/billing/credits-plan';
const VERIFY_API = '/api/v1/org/billing/checkout/verify';

const ERROR_OF: Record<string, BillingLinkError> = {
  not_org_owner: BillingLinkError.NotOwner,
  subscriptions_not_configured: BillingLinkError.NotConfigured,
  already_subscribed: BillingLinkError.AlreadySubscribed,
  no_customer: BillingLinkError.NoCustomer
};

function resultOf(sent: Sent): BillingLinkResult {
  if (sent.ok && typeof sent.body.url === 'string') {
    return { url: sent.body.url, currency: currencyOf(sent.body.currency) };
  }
  return { error: ERROR_OF[String(sent.body.error)] ?? BillingLinkError.Unavailable };
}

export async function checkoutLink(interval: CloudIntervalName, currency: Currency): Promise<BillingLinkResult> {
  return resultOf(await sendJson(withOrg(CHECKOUT_API), 'POST', { interval, currency }));
}

export async function portalLink(): Promise<BillingLinkResult> {
  return resultOf(await sendJson(withOrg(PORTAL_API), 'POST', {}));
}

export async function creditsLink(credits: number): Promise<BillingLinkResult> {
  return resultOf(await sendJson(withOrg(ONE_TIME_API), 'POST', { credits }));
}

export async function confirmCredits(sessionId: string): Promise<boolean> {
  const sent = await sendJson(withOrg(VERIFY_API), 'POST', { session_id: sessionId });

  return sent.ok && sent.body.paid === true;
}

export enum PlanStep {
  Subscribe = 'subscribe',
  Change = 'change',
  Cancel = 'cancel',
  Resume = 'resume'
}

export async function planStep(step: PlanStep, plan?: string): Promise<BillingLinkResult | { ok: true; url?: undefined; error?: undefined }> {
  const sent = await sendJson(withOrg(`${PLAN_API}/${step}`), 'POST', plan ? { plan } : {});
  if (sent.ok && typeof sent.body.url === 'string') {
    return resultOf(sent);
  }

  return sent.ok ? { ok: true } : { error: ERROR_OF[String(sent.body.error)] ?? BillingLinkError.Unavailable };
}
