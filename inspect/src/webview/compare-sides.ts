import type { TreeRow, TreesView } from '../messages';
import type { CompareOpen } from './compare-entry';

export enum Side {
  Base = 'base',
  Tree = 'tree'
}

export enum SideKind {
  Main = 'main',
  Worktree = 'worktree',
  Temporary = 'temporary',
  Branch = 'branch'
}

export type Choice = { row: TreeRow; kind: SideKind; reason: string | null };

export type Merge = { source: TreeRow; into: TreeRow };

export type Review = { base: string; path: string };

const NO_TEMPORARY = 'Temporary worktrees are not available here.';

export function kindOf(row: TreeRow, peeked: string[]): SideKind {
  if (row.primary) {
    return SideKind.Main;
  }
  if (!row.path) {
    return SideKind.Branch;
  }

  return peeked.includes(row.path) ? SideKind.Temporary : SideKind.Worktree;
}

export const choicesOf = (view: TreesView | null, peeked: string[]): Choice[] =>
  (view?.trees ?? []).map((row) => ({ row, kind: kindOf(row, peeked), reason: row.path || view?.peek ? null : NO_TEMPORARY }));

export const swapped = (open: CompareOpen): CompareOpen => ({ ...open, base: open.tree, tree: open.base });

export function mergeOf(left: TreeRow, right: TreeRow, peeked: string[]): Merge | null {
  if (left.primary === right.primary) {
    return null;
  }

  const [into, source] = left.primary ? [left, right] : [right, left];

  return source.path && !peeked.includes(source.path) ? { source, into } : null;
}

export const discardable = (row: TreeRow, peeked: string[]): boolean => kindOf(row, peeked) === SideKind.Worktree && !row.current;

export function reviewOf(left: TreeRow, right: TreeRow): Review | null {
  const [base, other] = right.primary ? [right, left] : [left, right];

  return other.path ? { base: base.branch, path: other.path } : null;
}
