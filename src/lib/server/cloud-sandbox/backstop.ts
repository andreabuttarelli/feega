import { Urgency, Verdict, emptySaved, fewOf, savingOf, type SaveTarget, type Saving } from './autosave';
import { Few } from './collect';
import { autosaveMachine } from './autosave-all';
import { copyOut, type CopyStore } from './copy';
import { filesFetched } from './files-fetched';
import type { SandboxRow } from './ledger-db';
import { change, changeAs, underClaim, type Claim } from './saved-claim';
import { SaveOutcome, type NotSaved } from './save-out';
import { WipPlace, visibilityOf, wipPlaceOf } from './visibility';
import { addingOf, isOwnRepo } from './own-files';
import { Pull, keptOf, saveRow, type SaveDeps } from './save-row';

export const OVERRUN_LIMIT_MS = 6 * 60 * 60 * 1000;

export enum Backstop {
  Off = 'off',
  Nothing = 'nothing',
  Saved = 'saved',
  Copied = 'copied',
  Held = 'held',
  Overrun = 'overrun'
}

export enum Alert {
  NotSaved = 'not-saved',
  Lost = 'lost',
  Removed = 'removed',
  Expiring = 'expiring'
}

const OTHER_SAVE_WAIT_MS = 60_000;
const UNANSWERED: NotSaved = { outcome: SaveOutcome.Failed, message: 'The machine did not answer.' };

export type BackstopDeps = SaveDeps & { copies?: CopyStore; alert?: (row: SandboxRow, kind: Alert, deleteOnMs?: number) => Promise<void> };

export type BackstopResult = { stop: boolean; how: Backstop };

async function setAside(deps: BackstopDeps, saving: Saving, claim: Claim, run: (script: string) => Promise<string>, present: number): Promise<boolean> {
  const { row, projectId, place } = saving;
  const kept = present > 0 ? await copyOut({ run, store: deps.copies!, orgId: row.orgId, projectId, nowMs: deps.nowMs() }, place) : null;
  if (kept && !kept.ok) {
    return false;
  }

  await changeAs(deps.saved!, projectId, claim, (now) => ({ ...now, lastError: SaveOutcome.FilesMissing, aside: kept ? { path: kept.path, atMs: deps.nowMs() } : (now.aside ?? null) }));

  return true;
}

async function copyOf(deps: BackstopDeps, saving: Saving, claim: Claim): Promise<boolean> {
  if (!deps.copies || !deps.saved) {
    return false;
  }

  const { row, projectId, repo, place } = saving;
  const baseSha = saving.baseSha;
  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
  const gh = !isOwnRepo(repo) && baseSha ? await deps.github?.(row.orgId).catch(() => null) : null;
  const delta = gh && baseSha ? { gh, repo, baseSha, few: fewOf(await deps.saved.get(projectId), baseSha) } : undefined;
  const result = await copyOut({ run, store: deps.copies, orgId: row.orgId, projectId, nowMs: deps.nowMs(), adding: addingOf(repo), delta }, place);
  if (!result.ok) {
    return result.missing ? setAside(deps, saving, claim, run, result.missing.present) : false;
  }

  let replaced: string | null = null;
  await changeAs(deps.saved, projectId, claim, (now) => {
    replaced = now.copy?.path ?? null;

    return { ...now, copy: { path: result.path, expiresAtMs: result.expiresAtMs }, held: result.held ?? now.held };
  });
  replaced && replaced !== result.path && (await deps.copies.remove(replaced).catch(() => undefined));

  return true;
}

export async function tell(deps: BackstopDeps, target: SaveTarget, kind: Alert): Promise<boolean> {
  const saving = savingOf(target);
  const { row, projectId } = saving;
  const previous = await deps.saved?.get(projectId);
  if (!deps.alert || !deps.saved || previous?.alertedAtMs) {
    return false;
  }

  await deps.alert({ ...row, projectId, repo: saving.repo, baseSha: saving.baseSha }, kind);
  await change(deps.saved, projectId, (now) => ({ ...(now ?? emptySaved(row.orgId, saving.baseSha as string, deps.nowMs())), alertedAtMs: deps.nowMs() }));

  return true;
}

async function staysPrivate(deps: BackstopDeps, saving: Saving): Promise<boolean> {
  const { row, repo } = saving;
  if (isOwnRepo(repo)) {
    return true;
  }

  const gh = await deps.github?.(row.orgId).catch(() => null);

  return gh ? wipPlaceOf(await visibilityOf(gh, repo)) === WipPlace.PrivateCopy : false;
}

async function sentBy(deps: BackstopDeps, saving: Saving, verdict: Verdict | null): Promise<boolean> {
  const saved = await deps.saved!.get(saving.projectId);

  return verdict === Verdict.Save && saved?.autosave.failures === 0 && saved.lastError === null;
}

async function takeAsMeant(deps: BackstopDeps, saving: Saving): Promise<void> {
  const { row, projectId } = saving;
  const baseSha = saving.baseSha as string;
  await change(deps.saved!, projectId, (now) => {
    const previous = now ?? emptySaved(row.orgId, baseSha, deps.nowMs());

    return { ...previous, fewMeantAt: baseSha, lastError: null, autosave: { ...previous.autosave, failures: 0, retryAtMs: 0 } };
  });
}

async function keptBy(deps: BackstopDeps, saving: Saving, claim: Claim): Promise<Backstop | null> {
  const verdict = await autosaveMachine({ ...deps, github: deps.github ?? (async () => null) }, saving, Urgency.Now, claim).catch(() => null);
  const inPrivate = await staysPrivate(deps, saving);
  if (inPrivate && (await sentBy(deps, saving, verdict))) {
    return Backstop.Copied;
  }
  if (!inPrivate && keptOf(await saveRow(deps, saving, Pull.Skip, claim).catch((): NotSaved => UNANSWERED))) {
    return Backstop.Saved;
  }

  return (await copyOf(deps, saving, claim)) ? Backstop.Copied : null;
}

export async function saveOrCopy(deps: BackstopDeps, target: SaveTarget, few = Few.Doubted): Promise<BackstopResult> {
  const saving = savingOf(target);
  const { row, projectId, place: where } = saving;
  const baseSha = saving.baseSha;
  if (!deps.saved || !baseSha) {
    return { stop: true, how: Backstop.Off };
  }
  if (few === Few.Meant) {
    await takeAsMeant(deps, saving);
  }
  if (!(await filesFetched(deps.provider, row.providerName, where).catch(() => true))) {
    return { stop: true, how: Backstop.Nothing };
  }

  const done = await underClaim({ store: deps.saved, projectId, seed: emptySaved(row.orgId, baseSha, deps.nowMs()), waitMs: OTHER_SAVE_WAIT_MS }, (claim) => keptBy(deps, saving, claim)).catch(() => null);
  if (done?.done) {
    return { stop: true, how: done.done };
  }

  const overrun = deps.nowMs() - (row.deadlineAtMs ?? deps.nowMs()) >= OVERRUN_LIMIT_MS;
  if (!overrun) {
    await tell(deps, saving, Alert.NotSaved);

    return { stop: false, how: Backstop.Held };
  }

  await tell(deps, saving, Alert.Lost);

  return { stop: true, how: Backstop.Overrun };
}
