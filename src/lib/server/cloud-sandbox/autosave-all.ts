import { Urgency, Verdict, autosaveTick, freshAutosave, type SavedStore } from './autosave';
import type { CopyStore } from './copy';
import type { GithubSave } from './github-write';
import { isOwnRepo, ownFilesPort } from './own-files';
import type { SandboxRow } from './ledger-db';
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
};

export type AutosaveTally = { machines: number; ticked: number; noGithub: number };

const NO_GITHUB = 'github-not-connected';
const busy = new Set<string>();

async function markNoGithub(saved: SavedStore, row: SandboxRow, nowMs: number): Promise<void> {
  const previous = await saved.get(row.projectId);
  const base = previous ?? { orgId: row.orgId, baseSha: row.baseSha as string, autosave: freshAutosave(null, nowMs), ref: '', lastSha: null, held: [], lastError: null };
  await change(saved, row.projectId, (now) => ({ ...(now ?? base), lastError: NO_GITHUB }));
}

export type MachineDeps = Pick<AutosaveDeps, 'provider' | 'saved' | 'copies' | 'github' | 'nowMs'>;

export async function autosaveMachine(deps: MachineDeps, row: SandboxRow, urgency: Urgency, claim?: Claim): Promise<Verdict | null> {
  if (!deps.saved) {
    return null;
  }

  const gh = isOwnRepo(row.repo) ? ownFilesPort() : await deps.github(row.orgId);
  if (!gh) {
    await markNoGithub(deps.saved, row, deps.nowMs());

    return null;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;

  return autosaveTick({ claim, run, gh, store: deps.saved, copies: deps.copies, busy, nowMs: deps.nowMs(), urgency, project: { id: row.projectId, orgId: row.orgId, repo: row.repo, baseSha: row.baseSha as string, name: row.repo.split('/')[1] } });
}

export async function autosaveAll(deps: AutosaveDeps): Promise<AutosaveTally> {
  const tally: AutosaveTally = { machines: 0, ticked: 0, noGithub: 0 };
  if (!deps.saved) {
    return tally;
  }

  const running = (await deps.store.live()).filter((row) => row.state === SandboxState.Running && row.baseSha);
  tally.machines = running.length;

  const broken: string[] = [];
  for (const row of running) {
    if (deps.inTime && !deps.inTime()) {
      break;
    }

    try {
      const verdict = await autosaveMachine(deps, row, Urgency.Quiet);
      tally[verdict === null ? 'noGithub' : 'ticked']++;
    } catch (error) {
      broken.push(`${row.providerName}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (broken.length > 0) {
    throw new Error(broken.join('; '));
  }

  return tally;
}
