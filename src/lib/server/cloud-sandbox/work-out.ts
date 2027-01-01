import { change, changeAs, type Claim } from './saved-claim';
import { emptySaved, fewOf, type SavedStore, type SavedWork } from './autosave';
import { collectChanges, heldBySize, MAX_FILE_BYTES, type Run } from './collect';
import type { GithubSave } from './github-write';
import { LEGACY_PLACE, type Place } from './places';
import { holdBack } from '../../../../packages/carry-on/src/secrets';
import { GithubRefused, SaveOutcome, errorCodeOf, logRefused, notSaved, notSavedBy, saveWork, type NotSaved, type SaveResult } from './save-out';

export type WorkOutContext = {
  claim?: Claim;
  run: Run;
  gh: GithubSave;
  store: SavedStore;
  project: { id: string; orgId: string; repo: string; baseSha: string; name: string };
  nowMs: number;
  pull: boolean;
};

const MEGABYTE = 1_000_000;

const tooBigMessage = (files: { path: string; bytes: number }[]): string =>
  `These files are over ${MAX_FILE_BYTES / MEGABYTE} MB and cannot be saved to GitHub from here: ${files.map((file) => `${file.path} (${Math.round(file.bytes / MEGABYTE)} MB)`).join(', ')}. Remove them or add them to .gitignore.`;

async function keep({ claim, store, project, nowMs }: WorkOutContext, fields: (now: SavedWork) => Partial<SavedWork>): Promise<void> {
  if (claim) {
    return changeAs(store, project.id, claim, (now) => ({ ...now, ...fields(now) }));
  }

  await change(store, project.id, (row) => {
    const now = row ?? emptySaved(project.orgId, project.baseSha, nowMs);

    return { ...now, ...fields(now) };
  });
}

async function remember(ctx: WorkOutContext, result: NotSaved): Promise<void> {
  const error = errorCodeOf(result);
  if (!error) {
    return;
  }

  logRefused(ctx.project, error);
  await keep(ctx, () => ({ lastError: error }));
}

export async function saveWorkOut(ctx: WorkOutContext, place: Place = LEGACY_PLACE): Promise<SaveResult> {
  const result = await workOut(ctx, place).catch((error: unknown) => {
    if (error instanceof GithubRefused) {
      return notSavedBy(error);
    }
    throw error;
  });
  if (result.outcome !== SaveOutcome.Saved) {
    await remember(ctx, result);
  }

  return result;
}

async function workOut(ctx: WorkOutContext, place: Place): Promise<SaveResult> {
  const { project, gh, store, run, nowMs } = ctx;
  const previous = await store.get(project.id);
  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(project.repo, project.baseSha), fewOf(previous, project.baseSha), place);
  if (missing) {
    return notSaved(SaveOutcome.FilesMissing);
  }

  const { sent, held: secret } = holdBack(changes);
  const held = [...secret, ...heldBySize(tooBig)];
  if (sent.length === 0 && tooBig.length > 0) {
    return { outcome: SaveOutcome.TooBig, message: tooBigMessage(tooBig) };
  }

  const result = await saveWork(gh, { repo: project.repo, baseSha: project.baseSha, name: project.name, changes: sent, existing: previous?.visible ?? null, pull: ctx.pull, nowMs });
  if (result.outcome !== SaveOutcome.Saved) {
    return result;
  }

  if (previous?.visible && result.sha === previous.visible.sha) {
    const visible = previous.visible;
    await keep(ctx, () => ({ visible: { ...visible, pullUrl: result.pullUrl ?? visible.pullUrl } }));

    return result;
  }

  await keep(ctx, (now) => ({ autosave: { ...now.autosave, savedAtMs: nowMs }, held, lastError: null, lastSha: result.sha, visible: { branch: result.branch, sha: result.sha, pullUrl: result.pullUrl ?? previous?.visible?.pullUrl ?? null } }));

  return result;
}
