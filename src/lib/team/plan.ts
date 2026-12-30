export enum TeamPlan {
  Solo = 'solo',
  FreeTeam = 'free_team',
  Team = 'team',
  Cloud = 'cloud',
  NeedsPayment = 'needs_payment'
}

export type PlanView = { plan: TeamPlan; editors: number; pastDue: boolean };
