import { ToView, type BranchOutcome, type BranchView, type ViewMessage } from '../messages';

export type BranchResult = { outcome: BranchOutcome; text: string };

export const branch = $state<{ view: BranchView | null; result: BranchResult | null }>({ view: null, result: null });

export function branchHeard(message: ViewMessage) {
  if (message.kind === ToView.GitBranches) {
    branch.view = message.view;
    return;
  }
  if (message.kind === ToView.GitBranchResult) {
    branch.result = { outcome: message.outcome, text: message.text };
  }
}
