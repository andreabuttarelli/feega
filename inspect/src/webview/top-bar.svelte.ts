import { barChanged, barOf, type BarItem, type BarOp } from '../agents/top-bar';
import { TabIcon } from '../host/data/view-icon';

const ICONS: string[] = Object.values(TabIcon);

class TopBar {
  items = $state.raw<BarItem[]>([]);
  before = $state.raw<BarItem[] | null>(null);
}

export const topBar = new TopBar();

export function changeBar(change: unknown): string | null {
  const next = barChanged(topBar.items, change, ICONS);
  if ('problem' in next) {
    return next.problem;
  }
  topBar.items = next.items;

  return null;
}

export function editBar(change: { op: BarOp; id: string; before?: string }) {
  changeBar(change) === null && (topBar.before = null);
}

export function undoBar() {
  topBar.items = topBar.before ?? topBar.items;
  topBar.before = null;
}

export function restoreBar(saved: unknown) {
  topBar.items = barOf(saved, ICONS);
  topBar.before = null;
}
