import { chargeMachines, type Charged, type Charging } from './machine-billing';
import { StopCause, stopSandbox, type Deps } from './service';

export async function chargeAndStop(deps: Deps, charging: Charging | null): Promise<Charged | null> {
  if (!charging) {
    return null;
  }

  const charged = await chargeMachines(charging, deps.nowMs());
  if (!charged.exhausted.length) {
    return charged;
  }

  for (const row of await deps.store.live()) {
    if (charged.exhausted.includes(row.orgId)) {
      await stopSandbox(deps, row, StopCause.Credits);
    }
  }

  return charged;
}
