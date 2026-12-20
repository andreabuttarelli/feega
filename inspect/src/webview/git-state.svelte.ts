import { PrState, ToView, type GitAction, type GitFix, type GitView, type PrView, type ViewMessage } from '../messages';

export type GitResult = { action: GitAction; ok: boolean; text: string; fix: GitFix };

const NO_PR: PrView = { state: PrState.None, number: null, url: null, base: null, files: [] };

export const git = $state<{ view: GitView | null; result: GitResult | null; pending: boolean; pr: PrView }>({ view: null, result: null, pending: false, pr: NO_PR });

export function gitHeard(message: ViewMessage) {
  if (message.kind === ToView.Git) {
    git.view = message.view;
    return;
  }
  if (message.kind === ToView.GitPr) {
    git.pr = message.view;
    return;
  }
  if (message.kind === ToView.GitResult) {
    git.result = { action: message.action, ok: message.ok, text: message.text, fix: message.fix };
    git.pending = false;
  }
}
