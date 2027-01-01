import type { Saving } from './autosave';
import type { SandboxRow } from './ledger-db';
import type { MachineProjectRow, MachineProjects } from './machine-projects';
import { ownRepoOf } from './own-files';
import { placeOf } from './places';
import { SandboxState } from './states';

export type RepoReader = (projectId: string) => Promise<string | null>;

export type NeighbourDeps = {
  machineProjects?: MachineProjects;
  repoOf?: RepoReader;
};

export enum NeighbourScope {
  All = 'all',
  Active = 'active',
  Left = 'left'
}

const included = (one: MachineProjectRow, scope: NeighbourScope): boolean => {
  if (!one.baseSha) {
    return false;
  }
  if (scope === NeighbourScope.Left) {
    return one.state === SandboxState.Deleted;
  }

  return one.state !== SandboxState.Deleted && (scope === NeighbourScope.All || one.state !== SandboxState.Stopped);
};

export async function neighboursOf(deps: NeighbourDeps, row: SandboxRow, scope: NeighbourScope = NeighbourScope.All): Promise<Saving[]> {
  if (!deps.machineProjects) {
    return [];
  }

  const rows = await deps.machineProjects.list(row.id);
  const kept = rows.filter((one) => included(one, scope));
  if (kept.length === 0) {
    return [];
  }
  if (!deps.repoOf) {
    throw new Error('repo reader missing');
  }

  const repoOf = deps.repoOf;

  return Promise.all(
    kept.map(async (one): Promise<Saving> => ({
      row,
      projectId: one.projectId,
      repo: (await repoOf(one.projectId)) ?? ownRepoOf(one.projectId),
      baseSha: one.baseSha,
      place: placeOf(one.projectId, one.port)
    }))
  );
}

export async function savingOfHosted(deps: NeighbourDeps, row: SandboxRow, proj: MachineProjectRow): Promise<Saving> {
  if (!deps.repoOf) {
    throw new Error('repo reader missing');
  }

  return {
    row,
    projectId: proj.projectId,
    repo: (await deps.repoOf(proj.projectId)) ?? ownRepoOf(proj.projectId),
    baseSha: proj.baseSha,
    place: placeOf(proj.projectId, proj.port)
  };
}
