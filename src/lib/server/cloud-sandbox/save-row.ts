import type { SavedStore } from './autosave';
import type { GithubSave } from './github-write';
import type { SandboxRow } from './ledger-db';
import type { SandboxProvider } from './provider';
import { SaveOutcome, type NotSaved, type SaveResult } from './save-out';
import { saveWorkOut } from './work-out';

export type SaveDeps = {
  provider: SandboxProvider;
  saved?: SavedStore;
  github?: (orgId: string) => Promise<GithubSave | null>;
  nowMs: () => number;
};

export enum Pull {
  Open = 'open',
  Skip = 'skip'
}

const NO_GITHUB: NotSaved = { outcome: SaveOutcome.NoWrite, message: "GitHub isn't connected. Connect GitHub, then save again." };
const NO_BASE: NotSaved = { outcome: SaveOutcome.Failed, message: 'This machine has no saved starting point, so its changes cannot be compared. Open the project again.' };
const NOT_READY: NotSaved = { outcome: SaveOutcome.Failed, message: 'Saving is not switched on yet.' };

export async function saveRow(deps: SaveDeps, row: SandboxRow, pull: Pull): Promise<SaveResult> {
  if (!deps.saved) {
    return NOT_READY;
  }
  if (!row.baseSha) {
    return NO_BASE;
  }

  const gh = await deps.github?.(row.orgId);
  if (!gh) {
    return NO_GITHUB;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;

  return saveWorkOut({ run, gh, store: deps.saved, project: { id: row.projectId, orgId: row.orgId, repo: row.repo, baseSha: row.baseSha, name: row.repo.split('/')[1] }, nowMs: deps.nowMs(), pull: pull === Pull.Open });
}

export const keptOf = (result: SaveResult): boolean => result.outcome === SaveOutcome.Saved || result.outcome === SaveOutcome.Nothing;
