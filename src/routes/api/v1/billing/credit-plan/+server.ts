import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { storePlanActive } from '$lib/server/ai-credits/store-plan';
import { AddOnKind } from '$lib/credit-plans';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { trialStateOf, trialViewOf } from '$lib/server/ai-credits/trial-state';
import { mayBill } from '$lib/server/org-billing';
import { PRO_TRY_CREDITS } from '$lib/pro-credits';
import { STORE_PLAN_CREDITS } from '$lib/server/subscription/store-credits';
import { MACHINE_HOUR_CREDITS, SMALL_EDIT_CREDITS_ABOUT } from '$lib/machine-rates';
import type { RequestHandler } from './$types';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

enum ManagedOn {
  Web = 'web',
  Store = 'store'
}

export const GET: RequestHandler = async ({ request, url }) => {
  if (!aiOffered(env)) {
    return json({ error: 'not_open' }, { status: HTTP_NOT_FOUND });
  }

  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const orgId = url.searchParams.get(ORG_PARAM);
  if (!orgId) {
    return json({ error: 'missing_org' }, { status: HTTP_BAD_REQUEST });
  }

  const { db, user } = bearer;
  const { data: visible } = await db.from('orgs').select('id').eq('id', orgId).maybeSingle();
  if (!visible) {
    return json({ error: 'no_organization' }, { status: HTTP_NOT_FOUND });
  }

  const [web, store, canBuy, trial] = await Promise.all([addOnStore(db).ofOrg(orgId, AddOnKind.AiCredits), storePlanActive(db, orgId), mayBill(db, orgId, user.id), trialStateOf(db as unknown as LedgerRpc, orgId)]);
  const managedOn = web ? ManagedOn.Web : store ? ManagedOn.Store : null;

  return json({ data: { orgId, canBuy, managedOn, costs: { machineHourCredits: MACHINE_HOUR_CREDITS, smallEditCredits: SMALL_EDIT_CREDITS_ABOUT, trialCredits: PRO_TRY_CREDITS, planCredits: STORE_PLAN_CREDITS }, trial: trialViewOf(trial) } });
};
