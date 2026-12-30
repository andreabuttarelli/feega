import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { storePlanActive } from '$lib/server/ai-credits/store-plan';
import { AddOnKind } from '$lib/credit-plans';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { trialStateOf, trialViewOf, type TrialState } from '$lib/server/ai-credits/trial-state';
import { can, OrgAction } from '$lib/org-roles';
import { CreditsSwitch, creditsSwitchOf, planOf, PlanState, SANDBOX_ALLOWANCE } from '$lib/server/cloud/plan';
import { orgRoleOf } from '$lib/server/cloud/access';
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

const NO_TRIAL: TrialState = { creditsLeft: 0, endsAt: null, paid: false };

const notOpen = () => json({ error: 'not_open' }, { status: HTTP_NOT_FOUND });

export const GET: RequestHandler = async ({ request, url }) => {
  const credits = creditsSwitchOf(env);
  const closed = (reply: Response) => (credits === CreditsSwitch.On ? reply : notOpen());

  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return closed(bearer);
  }

  const orgId = url.searchParams.get(ORG_PARAM);
  if (!orgId) {
    return closed(json({ error: 'missing_org' }, { status: HTTP_BAD_REQUEST }));
  }

  const { db, user } = bearer;
  const { data: visible } = await db.from('orgs').select('id').eq('id', orgId).maybeSingle();
  if (!visible) {
    return closed(json({ error: 'no_organization' }, { status: HTTP_NOT_FOUND }));
  }

  const role = await orgRoleOf(db, orgId, user.id);
  const { state } = await planOf(db, orgId);
  const onPlan = Boolean(role) && SANDBOX_ALLOWANCE[state].onCloudPlan;
  if (credits === CreditsSwitch.Off && !onPlan) {
    return notOpen();
  }

  const [web, store, trial] = await Promise.all([addOnStore(db).ofOrg(orgId, AddOnKind.AiCredits), storePlanActive(db, orgId), credits === CreditsSwitch.On ? trialStateOf(db as unknown as LedgerRpc, orgId) : NO_TRIAL]);
  const managedOn = web || (onPlan && state !== PlanState.CloudPaid) ? ManagedOn.Web : store ? ManagedOn.Store : null;
  const canBuy = role !== null && can(role, OrgAction.Billing);

  return json({ data: { orgId, canBuy, managedOn, costs: { machineHourCredits: MACHINE_HOUR_CREDITS, smallEditCredits: SMALL_EDIT_CREDITS_ABOUT, trialCredits: PRO_TRY_CREDITS, planCredits: STORE_PLAN_CREDITS }, trial: trialViewOf(trial) } });
};
