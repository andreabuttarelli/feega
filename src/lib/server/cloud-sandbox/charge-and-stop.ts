import { chargeMachines, type Charged, type Charging } from './machine-billing';
import type { SandboxRow } from './ledger-db';
import { CREDITS_GRACE_MS } from './limits';
import { StopCause, StopResult, stopSandbox, type Deps } from './service';

export { CREDITS_GRACE_MS };

type Stopper = (deps: Deps, row: SandboxRow, cause: StopCause) => Promise<StopResult>;

export type ChargedAndStopped = Charged & { kept: string[] };

async function wind(deps: Deps, row: SandboxRow, stop: Stopper, out: ChargedAndStopped): Promise<void> {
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

  out.kept.push(row.id);
  console.warn(JSON.stringify({ event: 'credits_out_kept_unsaved_work', sandboxId: row.id, orgId: row.orgId }));
}

export async function chargeAndStop(deps: Deps, charging: Charging | null, stop: Stopper = stopSandbox): Promise<ChargedAndStopped | null> {
  if (!charging) {
    return null;
  }

  const out: ChargedAndStopped = { ...(await chargeMachines(charging, deps.nowMs())), kept: [] };
  for (const row of await deps.store.live()) {
    if (out.exhausted.includes(row.orgId)) {
      await wind(deps, row, stop, out);
      continue;
    }

    if (row.creditsOutAtMs !== null) {
      await deps.store.patch(row.id, [row.state], { creditsOutAtMs: null });
    }
  }

  return out;
}
