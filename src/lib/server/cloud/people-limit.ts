import type { SupabaseClient } from '@supabase/supabase-js';
import { ENTITLEMENT_OF_PRICE, type Entitlement } from '$lib/credit-plans';
import { boughtTierOf } from './bought-tier';
import { PlanState, planOf } from './plan';

const FEWEST_PEOPLE = ENTITLEMENT_OF_PRICE[20].people;
const MOST_PEOPLE = ENTITLEMENT_OF_PRICE[100].people;

const PEOPLE_WITHOUT_TIER: Record<PlanState, number> = {
  [PlanState.SoloFree]: FEWEST_PEOPLE,
  [PlanState.FreeTeam]: FEWEST_PEOPLE,
  [PlanState.TeamUnpaid]: FEWEST_PEOPLE,
  [PlanState.CloudPaid]: FEWEST_PEOPLE,
  [PlanState.TeamPaid]: MOST_PEOPLE,
  [PlanState.Bypass]: MOST_PEOPLE
};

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
