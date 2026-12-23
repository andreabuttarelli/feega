import { emptySaved, type SavedStore } from './autosave';
import { NO_WRITE, NO_WRITE_ASKED } from '$lib/cloud/saved-summary';
import { Access, accessOf, type AccessPort } from './write-access';

export { NO_WRITE, NO_WRITE_ASKED };

type Project = { id: string; orgId: string };

export type WriteAsk = { port: AccessPort | null; repo: string; store: SavedStore; project: Project; baseSha: string | null; nowMs: number };

const isPermission = (error: string | null | undefined): boolean => error === NO_WRITE || error === NO_WRITE_ASKED;

async function rowOf(store: SavedStore, project: Project, baseSha: string | null, nowMs: number) {
  return (await store.get(project.id)) ?? emptySaved(project.orgId, baseSha ?? '', nowMs);
}

export async function checkWrite({ port, repo, store, project, baseSha, nowMs }: WriteAsk): Promise<Access> {
  if (!port) {
    return Access.Unknown;
  }

  const access = await accessOf(port, repo);
  if (access === Access.Unknown) {
    return access;
  }

  const previous = await store.get(project.id);
  if (access === Access.Allowed) {
    if (previous && isPermission(previous.lastError)) {
      await store.put(project.id, { ...previous, lastError: null });
    }

    return access;
  }

  if (previous?.lastError && !isPermission(previous.lastError)) {
    return access;
  }

  await store.put(project.id, { ...(await rowOf(store, project, baseSha, nowMs)), lastError: previous?.lastError === NO_WRITE_ASKED ? NO_WRITE_ASKED : NO_WRITE });

  return access;
}

export async function markAsked(store: SavedStore, project: Project, baseSha: string | null, nowMs: number): Promise<void> {
  const previous = await store.get(project.id);
  if (previous?.lastError && !isPermission(previous.lastError)) {
    return;
  }

  await store.put(project.id, { ...(await rowOf(store, project, baseSha, nowMs)), lastError: NO_WRITE_ASKED });
}
