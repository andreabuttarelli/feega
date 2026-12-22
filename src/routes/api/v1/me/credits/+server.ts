import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { openOrg } from '$lib/server/cli-auth';
import { orgCreditBuckets } from '$lib/server/credits';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { AddOnKind } from '$lib/credit-plans';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH, CREDITS_PLAN_ANCHOR, TOP_UP_ANCHOR } from '$lib/billing-path';
import { creditCurrencyOf, topUpsIn } from '$lib/credit-ladder';
import { machinesStopAt } from '$lib/server/cloud-sandbox/credits-out';

export const GET: RequestHandler = async ({ request, url }) => {
  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  const buckets = await orgCreditBuckets(call.supabase, call.orgId);
  const subscription = await addOnStore(call.supabase as never)
    .ofOrg(call.orgId, AddOnKind.AiCredits)
    .catch(() => null);
  const currency = creditCurrencyOf(subscription?.currency);
  const stopAt = await machinesStopAt(call.supabase, call.orgId);
  const page = `${appOrigin(url)}${BILLING_PATH}`;

  return json({
    balance: buckets.monthly + buckets.extra,
    monthly: buckets.monthly,
    plan: subscription !== null,
    packs: topUpsIn(currency),
    currency,
    buyUrl: `${page}#${TOP_UP_ANCHOR}`,
    planUrl: `${page}#${CREDITS_PLAN_ANCHOR}`,
    enabled: aiOffered(env),
    ...(stopAt && { machinesStopAt: stopAt })
  });
};
