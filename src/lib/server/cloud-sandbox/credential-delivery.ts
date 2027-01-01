import { CREDENTIAL_FILE } from './bootstrap';
import type { SandboxRow } from './ledger-db';
import type { MachineProjects } from './machine-projects';
import { LEGACY_PLACE, pathsOf, placeOf, type Place } from './places';
import type { Deps } from './service';
import { isLive } from './states';

export { CREDENTIAL_FILE };

const MS_PER_SECOND = 1000;

const encoder = new TextEncoder();

export type HostedCredential = { projectId: string; place: Place };

export type Delivering = Pick<Deps, 'provider'> & { machineProjects?: MachineProjects } & { credential?: (row: SandboxRow, projectId?: string) => Promise<{ token: string; expiresAtMs: number }> };

export const credentialBodyOf = (issued: { token: string; expiresAtMs: number }): string =>
  JSON.stringify({ token: issued.token, expires_at: Math.floor(issued.expiresAtMs / MS_PER_SECOND) });

export async function deliverCredential(deps: Delivering, row: SandboxRow, hosted?: HostedCredential): Promise<boolean> {
  if (!deps.credential) {
    return false;
  }

  const file = pathsOf(hosted?.place ?? LEGACY_PLACE).credential;
  const issued = await deps.credential(row, hosted?.projectId);
  await deps.provider.write(row.providerName, file, encoder.encode(credentialBodyOf(issued)));
  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', `chmod 600 ${file}`] });

  return true;
}

export async function refreshCredentials(deps: Delivering, rows: SandboxRow[]): Promise<number> {
  let renewed = 0;

  for (const row of rows) {
    renewed += await deliverCredential(deps, row).then(Number, () => 0);
    const others = (await deps.machineProjects?.list(row.id).catch(() => [])) ?? [];
    for (const one of others.filter((entry) => isLive(entry.state))) {
      renewed += await deliverCredential(deps, row, { projectId: one.projectId, place: placeOf(one.projectId, one.port) }).then(Number, () => 0);
    }
  }

  return renewed;
}
