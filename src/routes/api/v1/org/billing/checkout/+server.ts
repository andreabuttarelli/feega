import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { checkApiKeyWriteAccess, openOrg } from '$lib/server/cli-auth';
import { mayBill, orgBillingById } from '$lib/server/org-billing';
import { billingGrantsReady } from '$lib/server/billing-readiness';
import { PLAN } from '$lib/credit-ladder';
import { Currency } from '../../../../../../../packages/pricing/src/currency';
import { formatMoney } from '../../../../../../../packages/pricing/src/prices';
import { resolveCurrency, signalsOfHeaders } from '../../../../../../../packages/pricing/src/resolve';
import { sellableCurrencies } from '$lib/server/cloud-price-env';
import { BILLING_PATH, checkoutReturnUrls } from '$lib/billing-path';
import { appOrigin } from '$lib/server/app-url';
import { editorCount } from '$lib/server/team/seat-billing';
import type { Db } from '$lib/server/db/client';
import { TRIAL_DAYS } from '$lib/server/subscription/entitlements';
import { Channel } from '$lib/server/subscription/paid-source';
import { sellingBlock } from '$lib/server/subscription/paid-source-db';

import { CHECKOUT_LINK, statusForFailure } from '@feega/api-contracts';

const PLANS = [{ credits: PLAN.credits, label: `${formatMoney(PLAN.price, Currency.Eur)} / editor / month` }];

const refuse = (error: string, extra: Record<string, unknown> = {}) =>
  json({ error, ...extra }, { status: statusForFailure(CHECKOUT_LINK, error) });

async function chargeCurrency(
  request: Request,
  asked: string | undefined,
  customerId: string | null,
  lockedCurrency: (customerId: string) => Promise<Currency | null>
): Promise<Currency> {
  const billed = customerId ? await lockedCurrency(customerId) : null;
  const signals = signalsOfHeaders(request.headers);

  return resolveCurrency({ ...signals, explicit: asked ?? signals.explicit, billed, available: sellableCurrencies() });
}

export const POST: RequestHandler = async ({ request, url }) => {
  const { call, error } = await openOrg(request);
  if (error) return error;

  const { supabase, user, orgId, apiKey } = call;

  const readOnly = checkApiKeyWriteAccess(apiKey);
  if (readOnly) return readOnly;

  if (!(await billingGrantsReady(supabase))) {
    return refuse('purchases_not_ready');
  }

  const parsed = CHECKOUT_LINK.input.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return json({ error: 'invalid_input', details: parsed.error.issues }, { status: 400 });
  }

  const appBillingUrl = `${appOrigin(url)}${BILLING_PATH}`;

  if (!(await mayBill(supabase, orgId, user.id))) {
    return refuse('not_org_owner');
  }

  const wanted = parsed.data.credits;
  if (wanted != null && wanted !== PLAN.credits) {
    return refuse('unknown_plan', { plans: PLANS });
  }

  const billing = await orgBillingById(supabase, orgId);
  if (!billing) {
    return refuse('no_org_billing');
  }
  if (billing.subscriptionId) {
    return refuse('already_subscribed', { app_billing_url: appBillingUrl });
  }
  if (await sellingBlock(supabase as unknown as Db, orgId, Channel.Web)) {
    return refuse('managed_in_store', { app_billing_url: appBillingUrl });
  }

  try {
    const { subscriptionPriceId, cloudPriceId, customerCurrency, ensureOrgCustomer, createSubscriptionCheckout, hadSubscription } = await import('$lib/server/stripe');
    const interval = parsed.data.interval;
    const currency = interval ? await chargeCurrency(request, parsed.data.currency, billing.customerId, customerCurrency) : Currency.Eur;
    const priceId = interval ? cloudPriceId(interval, currency) : await subscriptionPriceId();
    if (!priceId) {
      return refuse('subscriptions_not_configured', { app_billing_url: appBillingUrl });
    }
    const customerId = await ensureOrgCustomer({
      id: billing.orgId,
      name: billing.orgName,
      stripe_customer_id: billing.customerId
    }, user.email);
    const checkoutUrl = await createSubscriptionCheckout({
      customerId,
      orgId: billing.orgId,
      priceId,
      credits: PLAN.credits,
      quantity: await editorCount(supabase as unknown as Db, billing.orgId),
      trialDays: (await hadSubscription(customerId)) ? undefined : TRIAL_DAYS,
      ...checkoutReturnUrls(appBillingUrl)
    });
    return json({ ok: true, url: checkoutUrl, plans: PLANS, currency });
  } catch (e) {
    return refuse('stripe_unavailable', { message: e instanceof Error ? e.message : undefined });
  }
};
