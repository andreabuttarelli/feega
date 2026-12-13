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

export type Row = { whenDirty: WhenDirty; refusal: string };

const NEVER_REFUSED = '';
const COMMIT_FIRST = 'Commit your {n} first, then ';

const allowed: Row = { whenDirty: WhenDirty.Allowed, refusal: NEVER_REFUSED };

export const POLICY: Record<BranchAction, Row> = {
  [BranchAction.Status]: allowed,
  [BranchAction.Branches]: allowed,
  [BranchAction.Worktrees]: allowed,
  [BranchAction.Commits]: allowed,
  [BranchAction.Create]: allowed,
  [BranchAction.OpenWorktree]: allowed,
  [BranchAction.Switch]: { whenDirty: WhenDirty.Refused, refusal: `${COMMIT_FIRST}switch branch.` },
  [BranchAction.CheckoutCommit]: { whenDirty: WhenDirty.Refused, refusal: `${COMMIT_FIRST}check out a commit.` }
};
