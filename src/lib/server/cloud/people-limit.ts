import type { SupabaseClient } from '@supabase/supabase-js';
import type { Entitlement } from '$lib/credit-plans';
import { boughtTierOf } from './bought-tier';
import { PEOPLE_WITHOUT_TIER, PlanState, planOf } from './plan';

export const peopleLimitOf = (state: PlanState, tier: Entitlement | null): number =>
  Math.max(PEOPLE_WITHOUT_TIER[state], tier?.people ?? 0);

export async function peopleClaimOf(db: SupabaseClient, orgId: string): Promise<{ people?: number }> {
  try {
    const [plan, tier] = await Promise.all([planOf(db, orgId), boughtTierOf(db, orgId)]);

    return { people: peopleLimitOf(plan.state, tier) };
  } catch (error) {
    console.error('[cloud] people limit not read', error);

    return {};
  }
}
