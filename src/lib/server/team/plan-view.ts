import { PlanState, type Plan } from '$lib/server/cloud/plan';
import { TeamPlan, type PlanView } from '$lib/team/plan';

const TEAM_PLAN_OF: Record<PlanState, TeamPlan> = {
  [PlanState.SoloFree]: TeamPlan.Solo,
  [PlanState.FreeTeam]: TeamPlan.FreeTeam,
  [PlanState.TeamUnpaid]: TeamPlan.NeedsPayment,
  [PlanState.TeamPaid]: TeamPlan.Team,
  [PlanState.CloudPaid]: TeamPlan.Cloud,
  [PlanState.Bypass]: TeamPlan.Team
};

export function planViewOf(plan: Plan, pastDue: boolean): PlanView {
  return { plan: TEAM_PLAN_OF[plan.state], editors: plan.editors, pastDue: pastDue && plan.state !== PlanState.CloudPaid };
}
