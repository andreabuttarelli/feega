import type { TreeActivity, TreeRow, TreesView } from '../messages';
import type { ComponentCompare } from './compare-component';
import { switchable } from './worktree-switch';

export type CompareTarget = { base: TreeRow; tree: TreeRow };

export type CompareOpen = CompareTarget & { route?: string; scrollY?: number; was?: Place; component?: ComponentCompare };

export const COMPARE_CODE = 'KeyC';

export const COMPARE_KEY_LABEL = '⌥C';

export const isCompareKey = (event: Pick<KeyboardEvent, 'altKey' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'code'>): boolean => event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.code === COMPARE_CODE;

export function pairOf(here: TreeRow, other: TreeRow): CompareTarget | null {
  if (!here.path || !other.path || here.path === other.path) {
    return null;
  }

  return other.primary ? { base: other, tree: here } : { base: here, tree: other };
}

export enum BarCompare {
  Hidden = 'hidden',
  Direct = 'direct',
  Menu = 'menu'
}

export type BarEntry = { kind: BarCompare.Hidden } | { kind: BarCompare.Direct; target: CompareTarget } | { kind: BarCompare.Menu; rows: TreeRow[] };

const HIDDEN: BarEntry = { kind: BarCompare.Hidden };

const recency = (row: TreeRow, latest: Record<string, TreeActivity>): number => (row.path ? (latest[row.path]?.at ?? 0) : 0);

export function barCompareOf(view: TreesView | null, latest: Record<string, TreeActivity>): BarEntry {
  const rows = switchable(view);
  const here = rows.find((row) => row.current);
  if (!here || rows.length < 2) {
    return HIDDEN;
  }

  const main = rows.find((row) => row.primary);
  if (!here.primary && main) {
    const target = pairOf(here, main);

    return target ? { kind: BarCompare.Direct, target } : HIDDEN;
  }

  const others = rows.filter((row) => !row.current).sort((a, b) => recency(b, latest) - recency(a, latest));
  const target = others.length === 1 ? pairOf(here, others[0]) : null;

  return target ? { kind: BarCompare.Direct, target } : { kind: BarCompare.Menu, rows: others };
}

export type Place = { mode: string; route: string; scrollY: number };

export function restoreOf(was: Place, now: Place): Partial<Place> {
  const moved: Partial<Place> = {};
  if (now.mode !== was.mode) {
    moved.mode = was.mode;
  }
  if (now.route !== was.route) {
    moved.route = was.route;
  }
  if (now.scrollY !== was.scrollY) {
    moved.scrollY = was.scrollY;
  }

  return moved;
}
