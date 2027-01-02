import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { billedCaller } from '$lib/server/cloud-sandbox/machine-auth-db';
import { orgCreditBuckets } from '$lib/server/credits';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { AddOnKind } from '$lib/credit-plans';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH, CREDITS_PLAN_ANCHOR, TOP_UP_ANCHOR } from '$lib/billing-path';
import { TOP_UPS_ON, creditCurrencyOf, topUpsOnSale } from '$lib/credit-ladder';
import { soldEdits, standouts } from '$lib/server/ai-credits/proxy-env';
import { machinesStopAt } from '$lib/server/cloud-sandbox/credits-out';

export const GET: RequestHandler = async ({ request, url }) => {
  const call = await billedCaller(request);
  if (call instanceof Response) {
    return call;
  }

  const buckets = await orgCreditBuckets(call.db, call.orgId);
  const subscription = await addOnStore(call.db as never)
    .ofOrg(call.orgId, AddOnKind.AiCredits)
    .catch(() => null);
  const currency = creditCurrencyOf(subscription?.currency);
  const stopAt = await machinesStopAt(call.db, call.orgId);
  const edits = await soldEdits();
  const page = `${appOrigin(url)}${BILLING_PATH}`;

  return json({
    balance: buckets.monthly + buckets.extra,
    monthly: buckets.monthly,
    ...(buckets.monthlyTotal > 0 && { monthlyTotal: buckets.monthlyTotal, renewsAt: buckets.monthlyEndsAt }),
    plan: subscription !== null,
    packs: topUpsOnSale(currency),
    currency,
    buyUrl: `${page}#${TOP_UPS_ON ? TOP_UP_ANCHOR : CREDITS_PLAN_ANCHOR}`,
    planUrl: `${page}#${CREDITS_PLAN_ANCHOR}`,
    enabled: aiOffered(env),
    ...(edits && { edits, ...(await standouts()) }),
    ...(stopAt && { machinesStopAt: stopAt })
  });
};
