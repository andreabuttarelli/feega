import type { SupabaseClient } from '@supabase/supabase-js';
import type { SharedEvent } from '../event';
import type { Db } from '$lib/server/db/client';
import { BillingPlan } from '$lib/billing-plan';
import { OrgAction, can, type OrgRole } from '$lib/org-roles';
import { seatStatus } from '$lib/server/team/seat-billing';
import { Access, accessOf } from '$lib/credits-view';
import type { Currency } from '../../../../../packages/pricing/src/currency';
import { currencyOfRequest } from '$lib/server/currency';
import { overviewOf, type SubscriptionOverview } from '$lib/server/subscription/manage';
import { creditCurrencyOf, topUpsOnSale } from '$lib/credit-ladder';
import { orgCreditBuckets } from '$lib/server/credits';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { cloudPlanActive } from '$lib/server/ai-credits/cloud-plan';
import { addOnView } from '$lib/server/ai-credits/addon-subscription';
import { AddOnKind, plansOf } from '$lib/credit-plans';
import { offered } from '$lib/server/ai-credits/proxy-env';
import { machinesStopAt } from '$lib/server/cloud-sandbox/credits-out';

async function overviewOrNull(db: Db, orgId: string): Promise<SubscriptionOverview | null> {
  try {
    return await overviewOf(db, orgId);
  } catch (e) {
    console.error('[billing] subscription overview unreadable', orgId, e);

    return null;
  }
}

async function planOrNull(db: Db, orgId: string) {
  try {
    return addOnView(await addOnStore(db).ofOrg(orgId, AddOnKind.AiCredits));
  } catch (e) {
    console.error('[billing] credits plan unreadable', orgId, e);

    return null;
  }
}

async function cloudPlanOrNot(db: Db, orgId: string): Promise<boolean> {
  try {
    return await cloudPlanActive(db, orgId);
  } catch (e) {
    console.error('[billing] cloud plan unreadable', orgId, e);

    return false;
  }
}

async function creditsOrNull(db: Db, orgId: string, requested: string) {
  try {
    const buckets = await orgCreditBuckets(db as unknown as SupabaseClient, orgId);
    const plan = await planOrNull(db, orgId);
    const currency = creditCurrencyOf(plan?.currency ?? requested);

    return {
      balance: buckets.monthly + buckets.extra,
      ...buckets,
      currency,
      packs: topUpsOnSale(currency),
      plans: plansOf(AddOnKind.AiCredits),
      plansOpen: offered(),
      plan
    };
  } catch (e) {
    console.error('[billing] credit balance unreadable', orgId, e);

    return null;
  }
}

async function customerBilledIn(db: Db, orgId: string): Promise<Currency | null> {
  try {
    const { data } = await (db as unknown as SupabaseClient).from('orgs').select('stripe_customer_id').eq('id', orgId).maybeSingle();
    const customerId = (data as { stripe_customer_id: string | null } | null)?.stripe_customer_id;
    if (!customerId) {
      return null;
    }

    const { customerCurrency } = await import('$lib/server/stripe');

    return await customerCurrency(customerId);
  } catch (e) {
    console.error('[billing] customer currency unreadable', orgId, e);

    return null;
  }
}

export const load = async ({ parent, locals, request }: SharedEvent) => {
  const { org } = await parent();
  const db = (await locals.db()) as Db;
  const seats = await seatStatus(db, org.id);
  const currency = currencyOfRequest(request, seats.paid ? seats.currency : await customerBilledIn(db, org.id));
  const [cloudPlan, overview, credits, stopAt] = await Promise.all([cloudPlanOrNot(db, org.id), overviewOrNull(db, org.id), creditsOrNull(db, org.id, currency), machinesStopAt(db as unknown as SupabaseClient, org.id)]);

  return {
    plan: seats.paid ? BillingPlan.Cloud : BillingPlan.Free,
    canManage: can(org.role as OrgRole, OrgAction.Billing),
    editors: seats.editors,
    seatsPaid: seats.paid ? (seats.seatsPaid ?? seats.editors) : 0,
    renewsAt: seats.paid ? (seats.renewsAt ?? seats.seatsPaidUntil) : null,
    endsAt: seats.endsAt,
    interval: seats.paid ? seats.interval : null,
    pastDue: seats.pastDue || seats.unpaid,
    currency,
    billedCurrency: seats.paid ? seats.currency : null,
    subscription: seats.paid ? overview : null,
    access: cloudPlan ? Access.Full : accessOf({ paymentFailed: seats.pastDue || seats.unpaid, planEnded: Boolean(seats.endsAt) && !seats.paid, editors: seats.editors, seatsPaid: seats.paid ? (seats.seatsPaid ?? seats.editors) : 0 }),
    credits,
    cloudPlan,
    machinesStopAt: stopAt,
    creditsOff: !offered()
  };
};
