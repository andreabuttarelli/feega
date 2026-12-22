import { autosaveTick, freshAutosave, type SavedStore } from './autosave';
import type { GithubSave } from './github-write';
import type { SandboxRow } from './ledger-db';
import type { SandboxProvider } from './provider';
import { SandboxState } from './states';

export type AutosaveDeps = {
  store: { live: () => Promise<SandboxRow[]> };
  provider: SandboxProvider;
  saved?: SavedStore;
  github: (orgId: string) => Promise<GithubSave | null>;
  nowMs: () => number;
};

export type AutosaveTally = { machines: number; ticked: number; noGithub: number };

const NO_GITHUB = 'github-not-connected';
const busy = new Set<string>();

async function markNoGithub(saved: SavedStore, row: SandboxRow, nowMs: number): Promise<void> {
  const previous = await saved.get(row.projectId);
  const base = previous ?? { orgId: row.orgId, baseSha: row.baseSha as string, autosave: freshAutosave(null, nowMs), ref: '', lastSha: null, held: [], lastError: null };
  await saved.put(row.projectId, { ...base, lastError: NO_GITHUB });
}

export async function autosaveAll(deps: AutosaveDeps): Promise<AutosaveTally> {
  const tally: AutosaveTally = { machines: 0, ticked: 0, noGithub: 0 };
  if (!deps.saved) {
    return tally;
  }

  const running = (await deps.store.live()).filter((row) => row.state === SandboxState.Running && row.baseSha);
  tally.machines = running.length;

  for (const row of running) {
    const gh = await deps.github(row.orgId);
    if (!gh) {
      await markNoGithub(deps.saved, row, deps.nowMs());
      tally.noGithub++;
      continue;
    }

    const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
    await autosaveTick({ run, gh, store: deps.saved, busy, nowMs: deps.nowMs(), project: { id: row.projectId, orgId: row.orgId, repo: row.repo, baseSha: row.baseSha as string, name: row.repo.split('/')[1] } });
    tally.ticked++;
  }

  return tally;
}
