import { targetOf, type Target } from './handlers';

export type Pairing = Target & { origin: string };

type PairingDb = { from: (table: string) => any };

const TABLE = 'site_pairings';
const COLUMNS = 'origin, repo, branch';
export const ORIGIN = /^https?:\/\/[^/\s]{1,253}$/;

export function pairingOf(body: { origin?: unknown; repo?: unknown; branch?: unknown } | null): Pairing | null {
  const target = targetOf(body?.repo, body?.branch);

  return target && typeof body?.origin === 'string' && ORIGIN.test(body.origin) ? { origin: body.origin, ...target } : null;
}

export async function pairingsOf(db: PairingDb, userId: string): Promise<Pairing[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq('user_id', userId);
  if (error) {
    throw new Error(`site pairings: ${error.message}`);
  }

  return data ?? [];
}

export async function savePairing(db: PairingDb, who: { userId: string; orgId: string }, pairing: Pairing): Promise<void> {
  const row = { user_id: who.userId, org_id: who.orgId, ...pairing, updated_at: new Date().toISOString() };
  const { error } = await db.from(TABLE).upsert(row, { onConflict: 'user_id,origin' });
  if (error) {
    throw new Error(`site pairings: ${error.message}`);
  }
}

export async function isPaired(db: PairingDb, userId: string, origin: unknown, target: Target): Promise<boolean> {
  if (typeof origin !== 'string' || !ORIGIN.test(origin)) {
    return false;
  }

  return (await pairingsOf(db, userId)).some((pairing) => pairing.origin === origin && pairing.repo === target.repo && pairing.branch === target.branch);
}
