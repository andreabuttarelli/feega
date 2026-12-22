import type { SavedWork } from './autosave';
import { COPY_TTL_MS, type CopyStore } from './copy';

export type SavedRowOf = { projectId: string; repo: string; saved: SavedWork };

export type Cleaning = {
  all: () => Promise<SavedRowOf[]>;
  put: (projectId: string, saved: SavedWork) => Promise<void>;
  copies: CopyStore;
  isMerged: (orgId: string, repo: string, sha: string) => Promise<boolean>;
  removeRef: (orgId: string, repo: string, ref: string) => Promise<void>;
  notifyKept: (projectId: string, repo: string) => Promise<void>;
  nowMs: () => number;
};

const DAY_MS = 86_400_000;
export const KEEP_UNCLAIMED_MS = 60 * DAY_MS;

async function cleanCopy(cleaning: Cleaning, { projectId, repo, saved }: SavedRowOf): Promise<SavedWork> {
  const copy = saved.copy;
  if (!copy || cleaning.nowMs() < copy.expiresAtMs) {
    return saved;
  }

  const claimed = Boolean(copy.downloadedAtMs) || (saved.lastSha !== null && (await cleaning.isMerged(saved.orgId, repo, saved.lastSha)));
  const abandoned = cleaning.nowMs() >= copy.expiresAtMs - COPY_TTL_MS + KEEP_UNCLAIMED_MS;
  if (claimed || abandoned) {
    await cleaning.copies.remove(copy.path);

    return { ...saved, copy: null };
  }
  if (copy.mailedAtMs) {
    return saved;
  }

  await cleaning.notifyKept(projectId, repo);

  return { ...saved, copy: { ...copy, mailedAtMs: cleaning.nowMs() } };
}

async function cleanRef(cleaning: Cleaning, { repo }: SavedRowOf, saved: SavedWork): Promise<SavedWork> {
  if (!saved.ref || !saved.lastSha || !(await cleaning.isMerged(saved.orgId, repo, saved.lastSha))) {
    return saved;
  }

  await cleaning.removeRef(saved.orgId, repo, saved.ref);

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
