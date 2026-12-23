import { CarryReady } from '$lib/projects/card';
import { SANDBOX_ALLOWANCE, type PlanState } from '$lib/server/cloud/plan';

export const carryReadyFor = (state: PlanState): CarryReady => (SANDBOX_ALLOWANCE[state].onCloudPlan ? CarryReady.Here : CarryReady.NeedsPro);
