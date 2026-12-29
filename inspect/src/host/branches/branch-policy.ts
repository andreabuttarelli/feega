export enum BranchAction {
  Status = 'status',
  Branches = 'branches',
  Worktrees = 'worktrees',
  Commits = 'commits',
  Switch = 'switch',
  Create = 'create',
  CheckoutCommit = 'checkout-commit',
  OpenWorktree = 'open-worktree'
}

export enum WhenDirty {
  Allowed = 'allowed',
  Refused = 'refused'
}

export enum WhenWorking {
  Allowed = 'allowed',
  Refused = 'refused'
}

export type Row = { whenDirty: WhenDirty; whenWorking: WhenWorking; refusal: string; busyRefusal: string };

const NEVER_REFUSED = '';
const COMMIT_FIRST = 'Commit your {n} first, then ';
const STILL_WORKING = "Feego is still working here. Try again when it's done.";

const allowed: Row = { whenDirty: WhenDirty.Allowed, whenWorking: WhenWorking.Allowed, refusal: NEVER_REFUSED, busyRefusal: NEVER_REFUSED };

export const POLICY: Record<BranchAction, Row> = {
  [BranchAction.Status]: allowed,
  [BranchAction.Branches]: allowed,
  [BranchAction.Worktrees]: allowed,
  [BranchAction.Commits]: allowed,
  [BranchAction.Create]: allowed,
  [BranchAction.OpenWorktree]: allowed,
  [BranchAction.Switch]: { whenDirty: WhenDirty.Refused, whenWorking: WhenWorking.Refused, refusal: `${COMMIT_FIRST}switch branch.`, busyRefusal: STILL_WORKING },
  [BranchAction.CheckoutCommit]: { whenDirty: WhenDirty.Refused, whenWorking: WhenWorking.Refused, refusal: `${COMMIT_FIRST}check out a commit.`, busyRefusal: STILL_WORKING }
};
