import { CREDENTIAL_FILE } from './bootstrap';
import type { SandboxRow } from './ledger-db';
import { NeighbourScope, neighboursOf, type NeighbourDeps } from './neighbours';
import { LEGACY_PLACE, pathsOf, type Place } from './places';
import type { Deps } from './service';

export { CREDENTIAL_FILE };

const MS_PER_SECOND = 1000;

const encoder = new TextEncoder();

export type HostedCredential = { projectId: string; place: Place };

export type Delivering = Pick<Deps, 'provider'> & NeighbourDeps & { credential?: (row: SandboxRow, projectId?: string) => Promise<{ token: string; expiresAtMs: number }> };

export async function deliverCredential(deps: Delivering, row: SandboxRow, hosted?: HostedCredential): Promise<boolean> {
  if (!deps.credential) {
    return false;
  }

  const file = pathsOf(hosted?.place ?? LEGACY_PLACE).credential;
  const { token, expiresAtMs } = await deps.credential(row, hosted?.projectId);
  await deps.provider.write(row.providerName, file, encoder.encode(JSON.stringify({ token, expires_at: Math.floor(expiresAtMs / MS_PER_SECOND) })));
  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', `chmod 600 ${file}`] });

  return true;
}

export async function refreshCredentials(deps: Delivering, rows: SandboxRow[]): Promise<number> {
  let renewed = 0;

  for (const row of rows) {
    renewed += await deliverCredential(deps, row).then(Number, () => 0);
    const others = await neighboursOf(deps, row, NeighbourScope.Active).catch(() => []);
    for (const one of others) {
      renewed += await deliverCredential(deps, row, { projectId: one.projectId, place: one.place }).then(Number, () => 0);
    }
  }

  return renewed;
}
