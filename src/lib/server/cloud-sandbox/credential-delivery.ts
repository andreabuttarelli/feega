import { CREDENTIAL_FILE } from './bootstrap';
import type { SandboxRow } from './ledger-db';
import type { Deps } from './service';

export { CREDENTIAL_FILE };

const MS_PER_SECOND = 1000;

const encoder = new TextEncoder();

export type Delivering = Pick<Deps, 'provider'> & { credential?: (row: SandboxRow) => Promise<{ token: string; expiresAtMs: number }> };

export async function deliverCredential(deps: Delivering, row: SandboxRow): Promise<boolean> {
  if (!deps.credential) {
    return false;
  }

  const { token, expiresAtMs } = await deps.credential(row);
  await deps.provider.write(row.providerName, CREDENTIAL_FILE, encoder.encode(JSON.stringify({ token, expires_at: Math.floor(expiresAtMs / MS_PER_SECOND) })));
  await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', `chmod 600 ${CREDENTIAL_FILE}`] });

  return true;
}

export async function refreshCredentials(deps: Delivering, rows: SandboxRow[]): Promise<number> {
  let renewed = 0;

  for (const row of rows) {
    renewed += await deliverCredential(deps, row).then(Number, () => 0);
  }

  return renewed;
}
