import type { SupabaseClient } from '@supabase/supabase-js';
import type { SharedEvent } from '../event';
import type { Db } from '$lib/server/db/client';
import { BillingPlan } from '$lib/billing-plan';
import { OrgAction, can, type OrgRole } from '$lib/org-roles';
import { seatStatus } from '$lib/server/team/seat-billing';
import { currencyOfRequest } from '$lib/server/currency';
import { sellableCurrencies } from '$lib/server/cloud-price-env';
import { overviewOf, type SubscriptionOverview } from '$lib/server/subscription/manage';
import { orgCreditBalance } from '$lib/server/credits';
import { TOP_UPS } from '$lib/credit-ladder';

async function overviewOrNull(db: Db, orgId: string): Promise<SubscriptionOverview | null> {
  try {
    return await overviewOf(db, orgId);
  } catch (e) {
    console.error('[billing] subscription overview unreadable', orgId, e);

    return null;
  }
}

async function creditsOrNull(db: Db, orgId: string) {
  try {
    return { balance: await orgCreditBalance(db as unknown as SupabaseClient, orgId), packs: TOP_UPS };
  } catch (e) {
    console.error('[billing] credit balance unreadable', orgId, e);

    return null;
  }
}

export const load = async ({ parent, locals, request }: SharedEvent) => {
  const { org } = await parent();
  const db = (await locals.db()) as Db;
  const [seats, overview, credits] = await Promise.all([seatStatus(db, org.id), overviewOrNull(db, org.id), creditsOrNull(db, org.id)]);

  return {
    plan: seats.paid ? BillingPlan.Cloud : BillingPlan.Free,
    canManage: can(org.role as OrgRole, OrgAction.Billing),
    editors: seats.editors,
    seatsPaid: seats.paid ? (seats.seatsPaid ?? seats.editors) : 0,
    renewsAt: seats.paid ? (seats.renewsAt ?? seats.seatsPaidUntil) : null,
    endsAt: seats.endsAt,
    interval: seats.paid ? seats.interval : null,
    pastDue: seats.pastDue || seats.unpaid,
    currency: currencyOfRequest(request, seats.paid ? seats.currency : null),
    currencies: sellableCurrencies(),
    billedCurrency: seats.paid ? seats.currency : null,
    subscription: seats.paid ? overview : null,
    credits
  };
};
