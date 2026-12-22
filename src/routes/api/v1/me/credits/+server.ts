import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { openOrg } from '$lib/server/cli-auth';
import { orgCreditBalance } from '$lib/server/credits';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH } from '$lib/billing-path';
import { PLAN_CURRENCY, TOP_UPS } from '$lib/credit-ladder';

export const GET: RequestHandler = async ({ request, url }) => {
  const { call, error } = await openOrg(request);
  if (error) {
    return error;
  }

  const balance = await orgCreditBalance(call.supabase, call.orgId);

  return json({ balance, packs: TOP_UPS, currency: PLAN_CURRENCY, buyUrl: `${appOrigin(url)}${BILLING_PATH}`, enabled: aiOffered(env) });
};
