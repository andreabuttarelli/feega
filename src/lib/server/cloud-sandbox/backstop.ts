import { Urgency, emptySaved } from './autosave';
import { autosaveMachine } from './autosave-all';
import { copyOut, type CopyStore } from './copy';
import type { SandboxRow } from './ledger-db';
import { Pull, keptOf, saveRow, type SaveDeps } from './save-row';

export const OVERRUN_LIMIT_MS = 6 * 60 * 60 * 1000;

export enum Backstop {
  Off = 'off',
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

export type BackstopDeps = SaveDeps & { copies?: CopyStore; alert?: (row: SandboxRow, kind: Alert) => Promise<void> };

export type BackstopResult = { stop: boolean; how: Backstop };

async function copyOf(deps: BackstopDeps, row: SandboxRow): Promise<boolean> {
  if (!deps.copies || !deps.saved) {
    return false;
  }

  const run = async (script: string) => (await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', script] })).stdout;
  const gh = row.baseSha ? await deps.github?.(row.orgId).catch(() => null) : null;
  const delta = gh && row.baseSha ? { gh, repo: row.repo, baseSha: row.baseSha } : undefined;
  const result = await copyOut({ run, store: deps.copies, orgId: row.orgId, projectId: row.projectId, nowMs: deps.nowMs(), delta });
  if (!result.ok) {
    return false;
  }

  const previous = (await deps.saved.get(row.projectId)) ?? emptySaved(row.orgId, row.baseSha!, deps.nowMs());
  await deps.saved.put(row.projectId, { ...previous, copy: { path: result.path, expiresAtMs: result.expiresAtMs } });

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

export async function saveOrCopy(deps: BackstopDeps, row: SandboxRow): Promise<BackstopResult> {
  if (!deps.saved || !row.baseSha) {
    return { stop: true, how: Backstop.Off };
  }
  await autosaveMachine({ ...deps, github: deps.github ?? (async () => null) }, row, Urgency.Now).catch(() => null);
  if (keptOf(await saveRow(deps, row, Pull.Skip))) {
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
