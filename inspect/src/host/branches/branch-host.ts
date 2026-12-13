import { BranchOutcome, ToView, type ViewMessage } from '../../messages';
import type { GitBranches, Outcome } from './git-branches';

type Ports = { branches: GitBranches; post: (message: ViewMessage) => unknown; moved: () => Promise<unknown> };

enum After {
  Reload = 'reload',
  Stay = 'stay'
}

export function branchHost({ branches, post, moved }: Ports) {
  let turn: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);

    return next;
  };

  const show = async () => {
    const view = await branches.view();
    await post({ kind: ToView.GitBranches, view });

    return view;
  };

  const act = (after: After, work: () => Promise<Outcome>) =>
    inTurn(async () => {
      const result = await work();
      await post({ kind: ToView.GitBranchResult, outcome: result.outcome, text: result.text });
      if (result.outcome === BranchOutcome.Done && after === After.Reload) {
        await moved();
      }
      await show();

      return result;
    });

  return {
    show: () => inTurn(show),
    switchBranch: (name: string) => act(After.Reload, () => branches.switchBranch(name)),
    createBranch: (name: string) => act(After.Reload, () => branches.createBranch(name)),
    checkoutCommit: (sha: string) => act(After.Reload, () => branches.checkoutCommit(sha)),
    openWorktree: (path: string) => act(After.Stay, () => branches.openWorktree(path))
  };
}

export type BranchHost = ReturnType<typeof branchHost>;
