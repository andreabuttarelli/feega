import type { Change } from './file-edits';
import type { LaterEdit } from '../messages';

const SHOWN_MAX = 5;

const lastSegment = (path: string) => path.split('/').pop() ?? path;

function laterEdit(change: Change): LaterEdit {
  const file = lastSegment(change.files[0] ?? change.at.replace(/:\d+:\d+$/, ''));
  return { file, text: `${change.prop} ${change.value}`.trim() };
}

export function revertPlan(later: Change[]) {
  return { count: later.length, shown: later.slice(0, SHOWN_MAX).map(laterEdit), more: Math.max(0, later.length - SHOWN_MAX) };
}
