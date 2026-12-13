import { BranchOutcome, ToView, type PullForm, type ViewMessage } from '../../messages';
import type { GitBranches, Outcome } from './git-branches';
import type { PullRequests } from './pull-request';

type Ports = { branches: GitBranches; pulls: PullRequests; post: (message: ViewMessage) => unknown; moved: () => Promise<unknown>; openUrl: (url: string) => unknown };

const HTTPS = /^https:\/\//;

enum After {
  Reload = 'reload',
  Stay = 'stay'
}

export function branchHost({ branches, pulls, post, moved, openUrl }: Ports) {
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
      await post({ kind: ToView.GitBranchResult, outcome: result.outcome, text: result.text, ...(result.url && { url: result.url }) });
      if (result.outcome === BranchOutcome.Done && after === After.Reload) {
        await moved();
      }
      await show();

      return result;
    });

  const pullState = () =>
    inTurn(async () => {
      const view = await pulls.view();
      await post({ kind: ToView.GitPull, view });

      return view;
    });

  return {
    show: () => inTurn(show),
    switchBranch: (name: string) => act(After.Reload, () => branches.switchBranch(name)),
    createBranch: (name: string) => act(After.Reload, () => branches.createBranch(name)),
    checkoutCommit: (sha: string) => act(After.Reload, () => branches.checkoutCommit(sha)),
    openWorktree: (path: string) => act(After.Stay, () => branches.openWorktree(path)),
    branchFromCurrent: (name: string) => act(After.Reload, () => branches.branchFromCurrent(name)),
    pullState,
    createPull: async (form: PullForm) => {
      const result = await act(After.Stay, () => pulls.create(form));
      await pullState();

      return result;
    },
    openPull: (url: string) => (HTTPS.test(url) ? void openUrl(url) : undefined)
  };
}

export type BranchHost = ReturnType<typeof branchHost>;
