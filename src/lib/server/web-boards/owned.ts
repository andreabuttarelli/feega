import type { SavedWork } from '$lib/server/cloud-sandbox/autosave';
import type { Deps } from '$lib/server/cloud-sandbox/service';
import { isLive } from '$lib/server/cloud-sandbox/states';
import { KEEPS_DISK } from '$lib/server/cloud-sandbox/provider';
import type { SandboxRow } from '$lib/server/cloud-sandbox/ledger-db';
import type { TeamProject } from '$lib/server/cloud/project-access';
import { carryOnEnabled } from '../../../../packages/carry-on/src/flag';
import { CARRY_REF_PREFIX } from '../../../../packages/carry-on/src/ref';

const CARRY_COPIES = 'carry-';

const notAllSaved = (row: SandboxRow, saved: SavedWork | null): boolean => {
  if (!KEEPS_DISK[row.provider] || saved?.web) {
    return false;
  }

  return saved ? saved.lastError !== null || saved.autosave.savedTree !== saved.autosave.seenTree : row.lastActivityAtMs !== null;
};

async function carriedNewer(deps: Deps, project: TeamProject, saved: SavedWork | null): Promise<boolean> {
  if (!carryOnEnabled(deps.env)) {
    return false;
  }

  const savedAtMs = saved?.autosave.savedAtMs ?? 0;
  const copies = (await deps.copies?.list(`${project.orgId}/${project.id}/${CARRY_COPIES}`)) ?? [];
  if (copies.some((copy) => copy.updatedAtMs > savedAtMs)) {
    return true;
  }

  const gh = await deps.github?.(project.orgId);
  const refs = (await gh?.matchingRefs?.(project.repo as string, CARRY_REF_PREFIX)) ?? [];
  const times = await Promise.all(refs.map(({ sha }) => gh!.commitInfo!(project.repo as string, sha)));

  return times.some(({ atMs }) => atMs > savedAtMs);
}

export async function openInCloud(deps: Deps, project: TeamProject, saved: SavedWork | null): Promise<boolean> {
  const row = await deps.store.byProject(project.id);
  if (row && (isLive(row.state) || notAllSaved(row, saved))) {
    return true;
  }
  if (await deps.shares.hosting(project.id, deps.nowMs(), null)) {
    return true;
  }

  return carriedNewer(deps, project, saved);
}
