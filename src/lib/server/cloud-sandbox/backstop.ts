import { Urgency, Verdict, emptySaved, fewOf } from './autosave';
import { Few } from './collect';
import { autosaveMachine } from './autosave-all';
import { copyOut, type CopyStore } from './copy';
import { filesFetched } from './files-fetched';
import type { SandboxRow } from './ledger-db';
import { SaveOutcome, type NotSaved } from './save-out';
import { WipPlace, visibilityOf, wipPlaceOf } from './visibility';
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
  Removed = 'removed'
}

const UNANSWERED: NotSaved = { outcome: SaveOutcome.Failed, message: 'The machine did not answer.' };

export type BackstopDeps = SaveDeps & { copies?: CopyStore; alert?: (row: SandboxRow, kind: Alert) => Promise<void> };

export type BackstopResult = { stop: boolean; how: Backstop };

async function setAside(deps: BackstopDeps, row: SandboxRow, run: (script: string) => Promise<string>, present: number): Promise<boolean> {
  const saved = deps.saved!;
  const previous = (await saved.get(row.projectId)) ?? emptySaved(row.orgId, row.baseSha!, deps.nowMs());
  const kept = present > 0 ? await copyOut({ run, store: deps.copies!, orgId: row.orgId, projectId: row.projectId, nowMs: deps.nowMs() }) : null;
  if (kept && !kept.ok) {
    return false;
  }

  await saved.put(row.projectId, { ...previous, lastError: SaveOutcome.FilesMissing, aside: kept ? { path: kept.path, atMs: deps.nowMs() } : (previous.aside ?? null) });

  return true;
}

async function copyOf(deps: BackstopDeps, row: SandboxRow): Promise<boolean> {
  if (!deps.copies || !deps.saved) {
    return false;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
  const gh = row.baseSha ? await deps.github?.(row.orgId).catch(() => null) : null;
  const delta = gh && row.baseSha ? { gh, repo: row.repo, baseSha: row.baseSha, few: fewOf(await deps.saved.get(row.projectId), row.baseSha) } : undefined;
  const result = await copyOut({ run, store: deps.copies, orgId: row.orgId, projectId: row.projectId, nowMs: deps.nowMs(), delta });
  if (!result.ok) {
    return result.missing ? setAside(deps, row, run, result.missing.present) : false;
  }

  const previous = (await deps.saved.get(row.projectId)) ?? emptySaved(row.orgId, row.baseSha!, deps.nowMs());
  await deps.saved.put(row.projectId, { ...previous, copy: { path: result.path, expiresAtMs: result.expiresAtMs }, held: result.held ?? previous.held });

  return true;
}

export async function tell(deps: BackstopDeps, row: SandboxRow, kind: Alert): Promise<boolean> {
  const previous = await deps.saved?.get(row.projectId);
  if (!deps.alert || !deps.saved || previous?.alertedAtMs) {
    return false;
  }

  await deps.alert(row, kind);
  await deps.saved.put(row.projectId, { ...(previous ?? emptySaved(row.orgId, row.baseSha!, deps.nowMs())), alertedAtMs: deps.nowMs() });

  return true;
}

async function staysPrivate(deps: BackstopDeps, row: SandboxRow): Promise<boolean> {
  const gh = await deps.github?.(row.orgId).catch(() => null);

  return gh ? wipPlaceOf(await visibilityOf(gh, row.repo)) === WipPlace.PrivateCopy : false;
}

async function sentBy(deps: BackstopDeps, row: SandboxRow, verdict: Verdict | null): Promise<boolean> {
  const saved = await deps.saved!.get(row.projectId);

  return verdict === Verdict.Save && saved?.autosave.failures === 0 && saved.lastError === null;
}

async function takeAsMeant(deps: BackstopDeps, row: SandboxRow): Promise<void> {
  const previous = (await deps.saved!.get(row.projectId)) ?? emptySaved(row.orgId, row.baseSha!, deps.nowMs());

  await deps.saved!.put(row.projectId, { ...previous, fewMeantAt: row.baseSha, lastError: null, autosave: { ...previous.autosave, failures: 0, retryAtMs: 0 } });
}

export async function saveOrCopy(deps: BackstopDeps, row: SandboxRow, few = Few.Doubted): Promise<BackstopResult> {
  if (!deps.saved || !row.baseSha) {
    return { stop: true, how: Backstop.Off };
  }
  if (few === Few.Meant) {
    await takeAsMeant(deps, row);
  }
  if (!(await filesFetched(deps.provider, row.providerName).catch(() => true))) {
    return { stop: true, how: Backstop.Nothing };
  }

  const verdict = await autosaveMachine({ ...deps, github: deps.github ?? (async () => null) }, row, Urgency.Now).catch(() => null);
  const inPrivate = await staysPrivate(deps, row);
  if (inPrivate && (await sentBy(deps, row, verdict))) {
    return { stop: true, how: Backstop.Copied };
  }
  if (!inPrivate && keptOf(await saveRow(deps, row, Pull.Skip).catch((): NotSaved => UNANSWERED))) {
    return { stop: true, how: Backstop.Saved };
  }
  if (await copyOf(deps, row)) {
    return { stop: true, how: Backstop.Copied };
  }

  const overrun = deps.nowMs() - (row.deadlineAtMs ?? deps.nowMs()) >= OVERRUN_LIMIT_MS;
  if (!overrun) {
    await tell(deps, row, Alert.NotSaved);

    return { stop: false, how: Backstop.Held };
  }

  await tell(deps, row, Alert.Lost);

  return { stop: true, how: Backstop.Overrun };
}
