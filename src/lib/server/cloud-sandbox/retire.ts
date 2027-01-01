import { Alert } from './backstop';
import type { SavedWork } from './autosave';
import { copyMadeAtMs } from './copy';
import { lastLifeOf } from './due';
import type { SandboxRow } from './ledger-db';
import { UNUSED_DELETE_MS, UNUSED_NOTICE_MS } from './limits';
import { NeighbourScope, neighboursOf } from './neighbours';
import { isOwnRepo } from './own-files';
import { ReconcileAction } from './reconcile';
import { change } from './saved-claim';
import { noteReconcile, type Deps } from './service';
import { SandboxState } from './states';

export enum Retired {
  Deleted = 'deleted',
  Kept = 'kept'
}

enum Mode {
  Off = 'off',
  DryRun = 'dry-run',
  On = 'on'
}

type Switch = { mode: Mode.Off | Mode.DryRun } | { mode: Mode.On; sinceMs: number };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function switchOf(value: string | undefined): Switch {
  if (value === Mode.DryRun) {
    return { mode: Mode.DryRun };
  }

  const sinceMs = value && DATE.test(value) ? Date.parse(value) : NaN;

  return Number.isFinite(sinceMs) ? { mode: Mode.On, sinceMs } : { mode: Mode.Off };
}

async function ownCopyProven(deps: Deps, saved: SavedWork | null, lifeMs: number): Promise<boolean> {
  if (!saved?.copy || saved.held.length > 0 || !deps.copies || copyMadeAtMs(saved.copy) < lifeMs) {
    return false;
  }

  const path = saved.copy.path;

  return deps.copies.list(path).then((entries) => entries.some((entry) => entry.path === path), () => false);
}

async function projectProven(deps: Deps, projectId: string, repo: string, lifeMs: number): Promise<boolean> {
  const saved = (await deps.saved?.get(projectId)) ?? null;
  if (isOwnRepo(repo)) {
    return ownCopyProven(deps, saved, lifeMs);
  }

  return (saved?.cleanAtMs ?? 0) >= lifeMs;
}

async function projectLife(deps: Deps, row: SandboxRow, projectId: string): Promise<number> {
  if (projectId === row.projectId) {
    return lastLifeOf(row);
  }

  const project = await deps.machineProjects?.find(row.id, projectId);

  return Math.max(project?.lastActivityAtMs ?? 0, project?.startedAtMs ?? 0) || lastLifeOf(row);
}

async function machineLife(deps: Deps, row: SandboxRow): Promise<number> {
  const others = await neighboursOf(deps, row, NeighbourScope.All);
  const lives = await Promise.all(others.map((one) => projectLife(deps, row, one.projectId)));

  return Math.max(lastLifeOf(row), ...lives);
}

async function provenOf(deps: Deps, row: SandboxRow): Promise<boolean> {
  if (!(await projectProven(deps, row.projectId, row.repo, await projectLife(deps, row, row.projectId)))) {
    return false;
  }

  const rows = (await deps.machineProjects?.list(row.id)) ?? [];
  if (rows.some((one) => one.state === SandboxState.Deleted && Boolean(one.baseSha))) {
    return false;
  }

  for (const one of await neighboursOf(deps, row, NeighbourScope.All)) {
    if (!(await projectProven(deps, one.projectId, one.repo, await projectLife(deps, row, one.projectId)))) {
      return false;
    }
  }

  return true;
}

async function report(deps: Deps, row: SandboxRow): Promise<void> {
  const lifeMs = await machineLife(deps, row);
  if (deps.nowMs() - lifeMs < UNUSED_DELETE_MS) {
    return;
  }

  console.warn(JSON.stringify({ event: 'sandbox_unused_dry_run', providerName: row.providerName, projectId: row.projectId, lastUsedAt: new Date(lifeMs).toISOString(), wouldDelete: await provenOf(deps, row) }));
}

async function tellFirst(deps: Deps, row: SandboxRow, deleteOnMs: number): Promise<void> {
  await deps.alert!(row, Alert.Expiring, deleteOnMs);
  await change(deps.saved!, row.projectId, (now) => (now ? { ...now, noticedAtMs: deps.nowMs() } : null));
}

export async function putBack(deps: Deps, row: SandboxRow, to: SandboxState): Promise<void> {
  await deps.store.move(row.id, [SandboxState.Deleted], to);
}

async function remove(deps: Deps, row: SandboxRow, lifeMs: number): Promise<Retired> {
  if (!(await deps.store.move(row.id, [row.state], SandboxState.Deleted))) {
    return Retired.Kept;
  }

  const fresh = await deps.store.byProject(row.projectId);
  if (fresh?.state !== SandboxState.Deleted || (await machineLife(deps, fresh)) !== lifeMs || !(await provenOf(deps, fresh))) {
    await putBack(deps, row, row.state);

    return Retired.Kept;
  }

  try {
    await deps.provider.remove(row.providerName);
  } catch (error) {
    await putBack(deps, row, row.state);
    throw error;
  }
  await noteReconcile(deps, ReconcileAction.DeleteIdle, { row, providerName: row.providerName }, 'unused for the retention period, nothing lived only on it');

  return Retired.Deleted;
}

export async function retire(deps: Deps, row: SandboxRow): Promise<Retired> {
  const chosen = switchOf(deps.env.SANDBOX_IDLE_DELETE);
  if (chosen.mode === Mode.DryRun) {
    await report(deps, row);
  }
  if (chosen.mode !== Mode.On || !deps.alert || !(await provenOf(deps, row))) {
    return Retired.Kept;
  }

  const nowMs = deps.nowMs();
  const lifeMs = await machineLife(deps, row);
  const dueAtMs = Math.max(lifeMs, chosen.sinceMs) + UNUSED_DELETE_MS;
  const noticedAtMs = (await deps.saved!.get(row.projectId))?.noticedAtMs ?? 0;
  if (noticedAtMs < lifeMs) {
    nowMs >= dueAtMs - UNUSED_NOTICE_MS && (await tellFirst(deps, row, Math.max(dueAtMs, nowMs + UNUSED_NOTICE_MS)));

    return Retired.Kept;
  }

  return nowMs >= Math.max(dueAtMs, noticedAtMs + UNUSED_NOTICE_MS) ? remove(deps, row, lifeMs) : Retired.Kept;
}
