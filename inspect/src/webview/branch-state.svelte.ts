import { ToView, type BranchOutcome, type BranchView, type PullView, type ViewMessage } from '../messages';

export type BranchResult = { outcome: BranchOutcome; text: string; url?: string };

export const branch = $state<{ view: BranchView | null; result: BranchResult | null; pull: PullView | null }>({ view: null, result: null, pull: null });

export function branchHeard(message: ViewMessage) {
  if (message.kind === ToView.GitBranches) {
    branch.view = message.view;
    return;
  }
  if (message.kind === ToView.GitPull) {
    branch.pull = message.view;
    return;
  }
  if (message.kind === ToView.GitBranchResult) {
    branch.result = { outcome: message.outcome, text: message.text, ...(message.url && { url: message.url }) };
  }
}
