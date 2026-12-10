import { AccessError, RepoRefusal, RepoRefused } from '$lib/server/cloud-vm/github';
import type { Hub } from '$lib/server/cloud-vm/api';
import { SaveRefusal, type RepoHost } from './save';

const REFUSAL_OF: Record<RepoRefusal, SaveRefusal> = {
  [RepoRefusal.NameTaken]: SaveRefusal.NameTaken,
  [RepoRefusal.NoPermission]: SaveRefusal.NoPermission
};

const refusalOf = (error: unknown): SaveRefusal | null => {
  if (error instanceof RepoRefused) {
    return REFUSAL_OF[error.refusal];
  }

  return error instanceof AccessError ? SaveRefusal.NoAccess : null;
};

async function attempt<T extends object>(run: () => Promise<T>) {
  try {
    return { ok: true as const, ...(await run()) };
  } catch (error) {
    const refusal = refusalOf(error);
    if (!refusal) {
      throw error;
    }

    return { ok: false as const, refusal };
  }
}

export const hostOf = (hub: Pick<Hub, 'createRepo' | 'startHistory'>): RepoHost => ({
  createRepo: (name) => attempt(() => hub.createRepo(name)),
  startHistory: (start) => attempt(async () => (await hub.startHistory(start), {}))
});
