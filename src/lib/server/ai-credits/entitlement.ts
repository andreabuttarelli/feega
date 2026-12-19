import type { SupabaseClient } from '@supabase/supabase-js';
import { planOf, PlanState, type Plan } from '$lib/server/cloud/plan';
import type { Entitlement, EntitlementReader } from './ports';

const BYPASS_SEATS = 1;

const SEATS_OF: Record<PlanState, (plan: Plan) => number | null> = {
  [PlanState.SoloFree]: () => null,
  [PlanState.FreeTeam]: () => null,
  [PlanState.TeamUnpaid]: () => null,
  [PlanState.TeamPaid]: (plan) => plan.seats,
  [PlanState.Bypass]: () => BYPASS_SEATS
};

export function planEntitlement(db: SupabaseClient): EntitlementReader {
  return {
    async of(orgId): Promise<Entitlement | null> {
      const plan = await planOf(db, orgId);
      const seats = SEATS_OF[plan.state](plan);

      return seats === null ? null : { seats };
    }
  };
}
