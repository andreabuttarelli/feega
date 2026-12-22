import { chargeMachines, type Charged, type Charging } from './machine-billing';
import type { SandboxRow } from './ledger-db';
import { CREDITS_GRACE_MS } from './limits';
import { StopCause, StopResult, stopSandbox, type Deps } from './service';

export { CREDITS_GRACE_MS };



type Stopper = (deps: Deps, row: SandboxRow, cause: StopCause) => Promise<StopResult>;

export type SavedOut = { saved: true; where: string } | { saved: false; why: string };

export type WorkSaver = (row: SandboxRow) => Promise<SavedOut>;

export type ChargedAndStopped = Charged & { kept: string[]; savedTo: Record<string, string>; notSaved: Record<string, string> };

async function stopSaved(deps: Deps, row: SandboxRow, stop: Stopper, save: WorkSaver, out: ChargedAndStopped): Promise<void> {
  const result = await save(row);
  if (!result.saved) {
    out.kept.push(row.id);
    out.notSaved[row.id] = result.why;
    console.warn(JSON.stringify({ event: 'credits_out_work_not_saved', sandboxId: row.id, orgId: row.orgId, why: result.why }));

    return;
  }

  out.savedTo[row.id] = result.where;
  console.warn(JSON.stringify({ event: 'credits_out_work_saved', sandboxId: row.id, orgId: row.orgId, where: result.where }));
  await stop(deps, row, StopCause.Confirmed);
}

async function wind(deps: Deps, row: SandboxRow, stop: Stopper, save: WorkSaver | null, out: ChargedAndStopped): Promise<void> {
  const nowMs = deps.nowMs();
  if (row.creditsOutAtMs === null) {
    await deps.store.patch(row.id, [row.state], { creditsOutAtMs: nowMs });
    console.warn(JSON.stringify({ event: 'credits_out_grace_started', sandboxId: row.id, orgId: row.orgId }));

    return;
  }

  if (nowMs - row.creditsOutAtMs < CREDITS_GRACE_MS) {
    return;
  }

  if ((await stop(deps, row, StopCause.Credits)) !== StopResult.Unsaved) {
    return;
  }

  if (save) {
    await stopSaved(deps, row, stop, save, out);

    return;
  }

  out.kept.push(row.id);
  console.warn(JSON.stringify({ event: 'credits_out_kept_unsaved_work', sandboxId: row.id, orgId: row.orgId }));
}

export async function chargeAndStop(deps: Deps, charging: Charging | null, stop: Stopper = stopSandbox, save: WorkSaver | null = null): Promise<ChargedAndStopped | null> {
  if (!charging) {
    return null;
  }

  const out: ChargedAndStopped = { ...(await chargeMachines(charging, deps.nowMs())), kept: [], savedTo: {}, notSaved: {} };
  for (const row of await deps.store.live()) {
    if (out.exhausted.includes(row.orgId)) {
      await wind(deps, row, stop, save, out);
      continue;
    }

    if (row.creditsOutAtMs !== null) {
      await deps.store.patch(row.id, [row.state], { creditsOutAtMs: null });
    }
  }

  return out;
}
