import type { TreeRow, TreesView } from '../messages';
import { pairOf, type CompareTarget } from './compare-entry';
import { switchable } from './worktree-switch';

export const APART_PLACEHOLDER = 'what do you want to try';
export const BRING_LABEL = 'bring it into the main one';
export const APART_LABEL = 'try it apart';

export const hereOf = (view: TreesView | null): TreeRow | null => switchable(view).find((row) => row.current) ?? null;

export const othersOf = (view: TreesView | null): TreeRow[] => switchable(view).filter((row) => !row.current);

export function bringOf(view: TreesView | null): CompareTarget | null {
  const here = hereOf(view);
  const main = switchable(view).find((row) => row.primary);

  return here && main && !here.primary ? pairOf(here, main) : null;
}

export function compareOf(view: TreesView | null, other: TreeRow): CompareTarget | null {
  const here = hereOf(view);

  return here ? pairOf(here, other) : null;
}

export const nameOf = (row: TreeRow): string => (row.primary ? `${row.branch} (the main one)` : row.branch);
