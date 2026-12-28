export enum ApprovalState {
  Approved = 'approved',
  Review = 'review'
}

export type ApprovalView = { route: string; state: ApprovalState; by: string; at: string; changed: string[] };
