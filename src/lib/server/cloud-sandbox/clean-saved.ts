import type { SavedWork } from './autosave';
import { COPY_TTL_MS, copyIsNewest, type CopyStore } from './copy';
import { isOwnRepo } from './own-files';

export type SavedRowOf = { projectId: string; repo: string; saved: SavedWork };

export enum WarningKind {
  Longer = 'longer',
  Final = 'final'
}

export type Warning = { kind: WarningKind; deleteOnMs: number };

export type Cleaning = {
  all: () => Promise<SavedRowOf[]>;
  put: (projectId: string, saved: SavedWork, seen: SavedWork) => Promise<boolean | void>;
  copies: CopyStore;
  isMerged: (orgId: string, repo: string, sha: string) => Promise<boolean>;
  removeRef: (orgId: string, repo: string, ref: string) => Promise<void>;
  notifyKept: (projectId: string, repo: string, warning: Warning) => Promise<void>;
  nowMs: () => number;
};

const DAY_MS = 86_400_000;
export const KEEP_UNCLAIMED_MS = 60 * DAY_MS;
const FINAL_NOTICE_MS = 7 * DAY_MS;

async function cleanCopy(cleaning: Cleaning, { projectId, repo, saved }: SavedRowOf): Promise<SavedWork> {
  const copy = saved.copy;
  if (!copy || cleaning.nowMs() < copy.expiresAtMs || (copyIsNewest(saved) && !copy.downloadedAtMs)) {
    return saved;
  }

  const now = cleaning.nowMs();
  const deleteOnMs = copy.expiresAtMs - COPY_TTL_MS + KEEP_UNCLAIMED_MS;
  const claimed = Boolean(copy.downloadedAtMs) || (saved.lastSha !== null && (await cleaning.isMerged(saved.orgId, repo, saved.lastSha)));
  if (claimed) {
    await cleaning.copies.remove(copy.path);

    return { ...saved, copy: null };
  }
  if (!copy.mailedAtMs) {
    await cleaning.notifyKept(projectId, repo, { kind: WarningKind.Longer, deleteOnMs });

    return { ...saved, copy: { ...copy, mailedAtMs: now } };
  }
  if (!copy.warnedAtMs && now >= deleteOnMs - FINAL_NOTICE_MS) {
    await cleaning.notifyKept(projectId, repo, { kind: WarningKind.Final, deleteOnMs });

    return { ...saved, copy: { ...copy, warnedAtMs: now } };
  }
  if (copy.warnedAtMs && now >= deleteOnMs && now >= copy.warnedAtMs + FINAL_NOTICE_MS) {
    await cleaning.copies.remove(copy.path);

    return { ...saved, copy: null };
  }

  return saved;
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
    if (isOwnRepo(row.repo)) {
      continue;
    }

    const cleaned = await cleanRef(cleaning, row, await cleanCopy(cleaning, row));
    if (cleaned !== row.saved) {
      await cleaning.put(row.projectId, cleaned, row.saved);
    }
  }
}
