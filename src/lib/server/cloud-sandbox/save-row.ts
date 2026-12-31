import { emptySaved, type SavedStore } from './autosave';
import { underClaim, type Claim } from './saved-claim';
import type { GithubSave } from './github-write';
import type { SandboxRow } from './ledger-db';
import type { SandboxProvider } from './provider';
import { SaveOutcome, type NotSaved, type SaveResult } from './save-out';
import { isOwnRepo } from './own-files';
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
const OWN_NO_REPO: NotSaved = { outcome: SaveOutcome.NoWrite, message: 'This project has no GitHub repository.' };
const NO_BASE: NotSaved = { outcome: SaveOutcome.Failed, message: 'This machine has no saved starting point, so its changes cannot be compared. Open the project again.' };
const OTHER_SAVE_WAIT_MS = 60_000;
const OTHER_SAVE: NotSaved = { outcome: SaveOutcome.Failed, message: 'Another save is still running. Try again in a moment.' };
const NOT_READY: NotSaved = { outcome: SaveOutcome.Failed, message: 'Saving is not switched on yet.' };

export async function saveRow(deps: SaveDeps, row: SandboxRow, pull: Pull, claim?: Claim): Promise<SaveResult> {
  if (!deps.saved) {
    return NOT_READY;
  }
  if (!row.baseSha) {
    return NO_BASE;
  }
  if (isOwnRepo(row.repo)) {
    return OWN_NO_REPO;
  }

  const gh = await deps.github?.(row.orgId);
  if (!gh) {
    return NO_GITHUB;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;

  const store = deps.saved;
  const baseSha = row.baseSha;
  const save = (held: Claim) => saveWorkOut({ claim: held, run, gh, store, project: { id: row.projectId, orgId: row.orgId, repo: row.repo, baseSha, name: row.repo.split('/')[1] }, nowMs: deps.nowMs(), pull: pull === Pull.Open });
  if (claim) {
    return save(claim);
  }

  const saving = await underClaim({ store, projectId: row.projectId, seed: emptySaved(row.orgId, row.baseSha, deps.nowMs()), waitMs: OTHER_SAVE_WAIT_MS }, save);

  return saving ? saving.done : OTHER_SAVE;
}

export const keptOf = (result: SaveResult): boolean => result.outcome === SaveOutcome.Saved || result.outcome === SaveOutcome.Nothing;
