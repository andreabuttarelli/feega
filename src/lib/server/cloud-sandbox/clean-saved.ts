import type { SavedWork } from './autosave';
import type { CopyStore } from './copy';

export type SavedRowOf = { projectId: string; repo: string; saved: SavedWork };

export type Cleaning = {
  all: () => Promise<SavedRowOf[]>;
  put: (projectId: string, saved: SavedWork) => Promise<void>;
  copies: CopyStore;
  isMerged: (repo: string, sha: string) => Promise<boolean>;
  removeRef: (repo: string, ref: string) => Promise<void>;
  wasDownloaded: (path: string) => Promise<boolean>;
  nowMs: () => number;
};

async function cleanCopy(cleaning: Cleaning, { repo, saved }: SavedRowOf): Promise<SavedWork> {
  if (!saved.copy || cleaning.nowMs() < saved.copy.expiresAtMs) {
    return saved;
  }

  const safe = (await cleaning.wasDownloaded(saved.copy.path)) || (saved.lastSha !== null && (await cleaning.isMerged(repo, saved.lastSha)));
  if (!safe) {
    return saved;
  }

  await cleaning.copies.remove(saved.copy.path);

  return { ...saved, copy: null };
}

async function cleanRef(cleaning: Cleaning, { repo }: SavedRowOf, saved: SavedWork): Promise<SavedWork> {
  if (!saved.ref || !saved.lastSha || !(await cleaning.isMerged(repo, saved.lastSha))) {
    return saved;
  }

  await cleaning.removeRef(repo, saved.ref);

  return { ...saved, ref: '', lastSha: null };
}

export async function cleanSaved(cleaning: Cleaning): Promise<void> {
  for (const row of await cleaning.all()) {
    const cleaned = await cleanRef(cleaning, row, await cleanCopy(cleaning, row));
    if (cleaned !== row.saved) {
      await cleaning.put(row.projectId, cleaned);
    }
  }
}
