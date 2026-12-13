export enum BranchAction {
  Status = 'status',
  Branches = 'branches',
  Worktrees = 'worktrees',
  Commits = 'commits',
  Switch = 'switch',
  Create = 'create',
  BranchFromCurrent = 'branch-from-current',
  CheckoutCommit = 'checkout-commit',
  OpenWorktree = 'open-worktree',
  Push = 'push',
  PullRequest = 'pull-request'
}

export enum WhenDirty {
  Allowed = 'allowed',
  Warned = 'warned',
  Refused = 'refused'
}

export type Row = { whenDirty: WhenDirty; refusal: string; warning: string };

const NO_TEXT = '';
const COMMIT_FIRST = 'Commit your {n} first, then ';
const NOT_INCLUDED = 'Your {n} {verb} not in the pull request.';

const FORCE_FLAGS = /^(--force(-with-lease|-if-includes)?(=.*)?|-f|\+.*)$/;

const allowed: Row = { whenDirty: WhenDirty.Allowed, refusal: NO_TEXT, warning: NO_TEXT };

export const POLICY: Record<BranchAction, Row> = {
  [BranchAction.Status]: allowed,
  [BranchAction.Branches]: allowed,
  [BranchAction.Worktrees]: allowed,
  [BranchAction.Commits]: allowed,
  [BranchAction.Create]: allowed,
  [BranchAction.BranchFromCurrent]: allowed,
  [BranchAction.OpenWorktree]: allowed,
  [BranchAction.Push]: allowed,
  [BranchAction.PullRequest]: { whenDirty: WhenDirty.Warned, refusal: NO_TEXT, warning: NOT_INCLUDED },
  [BranchAction.Switch]: { whenDirty: WhenDirty.Refused, refusal: `${COMMIT_FIRST}switch branch.`, warning: NO_TEXT },
  [BranchAction.CheckoutCommit]: { whenDirty: WhenDirty.Refused, refusal: `${COMMIT_FIRST}check out a commit.`, warning: NO_TEXT }
};

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const warningOf = (action: BranchAction, dirty: number): string =>
  dirty ? POLICY[action].warning.replace('{n}', plural(dirty, 'uncommitted change')).replace('{verb}', dirty === 1 ? 'is' : 'are') : NO_TEXT;

export const pushArgs = (branch: string): string[] => {
  const args = ['push', '-u', 'origin', branch];
  if (args.some((arg) => FORCE_FLAGS.test(arg))) {
    throw new Error('A push never forces.');
  }

  return args;
};
