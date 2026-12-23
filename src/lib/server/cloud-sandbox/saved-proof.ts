import { copyIsNewest, copyMadeAtMs } from './copy';
import type { SavedWork } from './autosave';

export enum Holder {
  None = 'none',
  Github = 'github',
  Copy = 'copy'
}

export function holderOf(saved: SavedWork | null, lastActivityAtMs: number): Holder {
  if (!saved) {
    return Holder.None;
  }
  if (saved.autosave.savedTree !== null && saved.autosave.savedTree === saved.autosave.seenTree) {
    return Holder.Github;
  }
  if (saved.copy != null && copyIsNewest(saved) && copyMadeAtMs(saved.copy) >= lastActivityAtMs) {
    return Holder.Copy;
  }

  return Holder.None;
}
