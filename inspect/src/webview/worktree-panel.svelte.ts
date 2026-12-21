import { BranchOutcome, ToView, type TreeActivity, type TreePreview, type TreeReview, type TreeRow, type TreesView, type ViewMessage } from '../messages';

export type TreeNote = { outcome: BranchOutcome; text: string; path?: string };

export type CompareTarget = { base: TreeRow; tree: TreeRow };

const FALLBACK_BRANCH = 'main';

export const worktrees = $state<{ open: boolean; switcher: boolean; follow: boolean }>({ open: false, switcher: false, follow: false });

export const activity = $state<{ latest: Record<string, TreeActivity> }>({ latest: {} });

export const trees = $state<{ view: TreesView | null; note: TreeNote | null; review: TreeReview | null; previews: TreePreview[]; compare: CompareTarget | null }>({ view: null, note: null, review: null, previews: [], compare: null });

export const currentBranch = (): string => trees.view?.trees.find((tree) => tree.current)?.branch ?? FALLBACK_BRANCH;

export const previewOf = (path: string | null): TreePreview | undefined => trees.previews.find((preview) => preview.path === path);

export function treesHeard(message: ViewMessage) {
  if (message.kind === ToView.Trees) {
    trees.view = message.view;
    return;
  }
  if (message.kind === ToView.TreeResult) {
    trees.note = { outcome: message.outcome, text: message.text, path: message.path };
    return;
  }
  if (message.kind === ToView.TreeReview) {
    trees.review = message.review;
    return;
  }
  if (message.kind === ToView.TreePreview) {
    trees.previews = message.previews;
    return;
  }
  if (message.kind === ToView.TreeActivity) {
    activity.latest = { ...activity.latest, [message.activity.path]: message.activity };
  }
}
