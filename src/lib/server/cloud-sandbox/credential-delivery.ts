import { CREDENTIAL_FILE } from './bootstrap';
import type { SandboxRow } from './ledger-db';
import { LEGACY_PLACE, pathsOf, type Place } from './places';
import type { Deps } from './service';

export { CREDENTIAL_FILE };

const MS_PER_SECOND = 1000;

const encoder = new TextEncoder();

export type Delivering = Pick<Deps, 'provider'> & { credential?: (row: SandboxRow) => Promise<{ token: string; expiresAtMs: number }> };

export async function deliverCredential(deps: Delivering, row: SandboxRow, place: Place = LEGACY_PLACE): Promise<boolean> {
  if (!deps.credential) {
    return false;
  }

  const file = pathsOf(place).credential;
  const { token, expiresAtMs } = await deps.credential(row);
  await deps.provider.write(row.providerName, file, encoder.encode(JSON.stringify({ token, expires_at: Math.floor(expiresAtMs / MS_PER_SECOND) })));
  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', `chmod 600 ${file}`] });

  return true;
}

export async function refreshCredentials(deps: Delivering, rows: SandboxRow[], place: Place = LEGACY_PLACE): Promise<number> {
  let renewed = 0;

  for (const row of rows) {
    renewed += await deliverCredential(deps, row, place).then(Number, () => 0);
  }

  return renewed;
}
