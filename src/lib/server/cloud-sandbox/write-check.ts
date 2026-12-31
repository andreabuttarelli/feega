import { emptySaved, type SavedStore } from './autosave';
import { NO_WRITE, NO_WRITE_ASKED } from '$lib/cloud/saved-summary';
import { change } from './saved-claim';
import { Access, accessOf, type AccessPort } from './write-access';
import { isOwnRepo } from './own-files';

export { NO_WRITE, NO_WRITE_ASKED };

type Project = { id: string; orgId: string };

export type WriteAsk = { port: AccessPort | null; repo: string; store: SavedStore; project: Project; baseSha: string | null; nowMs: number };

const isPermission = (error: string | null | undefined): boolean => error === NO_WRITE || error === NO_WRITE_ASKED;

export async function checkWrite({ port, repo, store, project, baseSha, nowMs }: WriteAsk): Promise<Access> {
  if (!port || isOwnRepo(repo)) {
    return Access.Unknown;
  }

  const access = await accessOf(port, repo);
  if (access === Access.Unknown) {
    return access;
  }

  const previous = await store.get(project.id);
  if (access === Access.Allowed) {
    if (previous && isPermission(previous.lastError)) {
      await change(store, project.id, (now) => (now && isPermission(now.lastError) ? { ...now, lastError: null } : null));
    }

    return access;
  }

  if (previous?.lastError && !isPermission(previous.lastError)) {
    return access;
  }

  await change(store, project.id, (now) => ({ ...(now ?? emptySaved(project.orgId, baseSha ?? '', nowMs)), lastError: now?.lastError === NO_WRITE_ASKED ? NO_WRITE_ASKED : NO_WRITE }));

  return access;
}

export async function markAsked(store: SavedStore, project: Project, baseSha: string | null, nowMs: number): Promise<void> {
  const previous = await store.get(project.id);
  if (previous?.lastError && !isPermission(previous.lastError)) {
    return;
  }

  await change(store, project.id, (now) => ({ ...(now ?? emptySaved(project.orgId, baseSha ?? '', nowMs)), lastError: NO_WRITE_ASKED }));
}
