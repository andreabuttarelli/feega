import { Urgency, Verdict, autosaveTick, freshAutosave, savingOf, type SaveTarget, type SavedStore, type Saving } from './autosave';
import type { CopyStore } from './copy';
import type { GithubSave } from './github-write';
import { isOwnRepo, ownFilesPort } from './own-files';
import type { SandboxRow } from './ledger-db';
import type { MachineProjects } from './machine-projects';
import { savingOfHosted, type RepoReader } from './neighbours';
import type { SandboxProvider } from './provider';
import { change, type Claim } from './saved-claim';
import { SandboxState } from './states';

export type AutosaveDeps = {
  store: { live: () => Promise<SandboxRow[]> };
  provider: SandboxProvider;
  saved?: SavedStore;
  copies?: CopyStore;
  github: (orgId: string) => Promise<GithubSave | null>;
  nowMs: () => number;
  inTime?: () => boolean;
  machineProjects?: MachineProjects;
  repoOf?: RepoReader;
};

export type AutosaveTally = { machines: number; ticked: number; noGithub: number };

const NO_GITHUB = 'github-not-connected';
const busy = new Set<string>();

export type { Saving } from './autosave';

async function markNoGithub(saved: SavedStore, saving: Saving, nowMs: number): Promise<void> {
  const { row, projectId } = saving;
  const previous = await saved.get(projectId);
  const base = previous ?? { orgId: row.orgId, baseSha: saving.baseSha as string, autosave: freshAutosave(null, nowMs), ref: '', lastSha: null, held: [], lastError: null };
  await change(saved, projectId, (now) => ({ ...(now ?? base), lastError: NO_GITHUB }));
}

export type MachineDeps = Pick<AutosaveDeps, 'provider' | 'saved' | 'copies' | 'github' | 'nowMs'>;

export async function autosaveMachine(deps: MachineDeps, target: SaveTarget, urgency: Urgency, claim?: Claim): Promise<Verdict | null> {
  if (!deps.saved) {
    return null;
  }

  const saving = savingOf(target);
  const { row, projectId, repo, place: where } = saving;
  const gh = isOwnRepo(repo) ? ownFilesPort() : await deps.github(row.orgId);
  if (!gh) {
    await markNoGithub(deps.saved, saving, deps.nowMs());

    return null;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;

  return autosaveTick({ claim, run, gh, store: deps.saved, copies: deps.copies, busy, nowMs: deps.nowMs(), urgency, project: { id: projectId, orgId: row.orgId, repo, baseSha: saving.baseSha as string, name: repo.split('/')[1] } }, where);
}

const SERVING: ReadonlySet<SandboxState> = new Set([SandboxState.Running, SandboxState.Warning]);

export async function autosaveAll(deps: AutosaveDeps): Promise<AutosaveTally> {
  const tally: AutosaveTally = { machines: 0, ticked: 0, noGithub: 0 };
  if (!deps.saved) {
    return tally;
  }

  const running = (await deps.store.live()).filter((row) => row.state === SandboxState.Running);
  const broken: string[] = [];

  for (const row of running) {
    if (deps.inTime && !deps.inTime()) {
      break;
    }

    if (row.baseSha) {
      tally.machines++;
      try {
        const verdict = await autosaveMachine(deps, row, Urgency.Quiet);
        tally[verdict === null ? 'noGithub' : 'ticked']++;
      } catch (error) {
        broken.push(`${row.providerName}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (!deps.machineProjects) {
      continue;
    }

    try {
      const list = await deps.machineProjects.list(row.id);
      const serving = list.filter((one) => one.baseSha && SERVING.has(one.state));
      for (const proj of serving) {
        if (deps.inTime && !deps.inTime()) {
          break;
        }
        try {
          const target = await savingOfHosted(deps, row, proj);
          const verdict = await autosaveMachine(deps, target, Urgency.Quiet);
          tally[verdict === null ? 'noGithub' : 'ticked']++;
        } catch (error) {
          broken.push(`${row.providerName}:${proj.projectId}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } catch (error) {
      broken.push(`${row.providerName}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (broken.length > 0) {
    throw new Error(broken.join('; '));
  }

  return tally;
}
