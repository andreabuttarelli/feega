import { RunStatus, type RunView } from '../host/agent-runs/run-view';

export enum Worktree {
  None = 'none',
  Idle = 'idle',
  Working = 'working'
}

export const worktreeOf = (run: RunView | null): Worktree => {
  if (!run) {
    return Worktree.None;
  }

  return run.status === RunStatus.Working ? Worktree.Working : Worktree.Idle;
};
