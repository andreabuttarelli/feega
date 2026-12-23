import { copyIsNewest } from './copy';
import type { SavedWork } from './autosave';

export function workIsSafe(saved: SavedWork | null, nowMs: number): boolean {
  if (!saved) {
    return false;
  }

  const onGithub = saved.autosave.savedTree !== null && saved.autosave.savedTree === saved.autosave.seenTree;
  const inCopy = saved.copy != null && saved.copy.expiresAtMs > nowMs && copyIsNewest(saved);

  return onGithub || inCopy;
}
