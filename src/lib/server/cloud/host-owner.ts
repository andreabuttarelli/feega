import type { SupabaseClient } from '@supabase/supabase-js';
import { HostAction, verifyProof } from '../../../../packages/share-protocol/src/host-proof';
import type { HostRow } from './host-registry';
import { ownerGrantSecret, readOwnerGrant } from './owner-grant';

export enum Owner {
  Yes = 'yes',
  No = 'no'
}

export type OwnerAsk = { id: string; proof: string; grant?: string; userId?: string };

export type OwnerAnswer = { owner: Owner.Yes; userId: string; grantId?: string } | { owner: Owner.No };

const NOT_THE_OWNER: OwnerAnswer = { owner: Owner.No };

function failure(error: { message: string }): Error {
  return new Error(`host owner: ${error.message}`);
}

const reachable = ({ revoked_at, paired_at, remote_enabled }: HostRow): boolean => revoked_at === null && Boolean(paired_at) && remote_enabled !== false;

async function whoIsAsked(ask: OwnerAsk, host: HostRow, nowMs: number): Promise<{ userId: string; grantId?: string } | null> {
  if (typeof ask.grant === 'string') {
    const secret = ownerGrantSecret();
    const grant = secret ? await readOwnerGrant(secret, ask.grant, nowMs) : null;

    return grant && grant.hostId === host.id ? { userId: grant.userId, grantId: grant.grantId } : null;
  }

  return typeof ask.userId === 'string' ? { userId: ask.userId } : null;
}

async function stillInOrg(db: SupabaseClient, host: HostRow): Promise<boolean> {
  const { data, error } = await db.from('orgs_members').select('role').eq('org_id', host.org_id).eq('user_id', host.owner_user_id).maybeSingle();
  if (error) {
    throw failure(error);
  }

  return data !== null;
}

export async function checkOwner(db: SupabaseClient, ask: OwnerAsk, now: Date): Promise<OwnerAnswer> {
  const { data, error } = await db.from('hosts').select('*').eq('id', ask.id).maybeSingle();
  if (error) {
    throw failure(error);
  }

  const host = data as HostRow | null;
  if (!host?.public_key || !(await verifyProof(host.public_key, ask.proof, host.id, HostAction.Owner, now.getTime())) || !reachable(host)) {
    return NOT_THE_OWNER;
  }

  const asked = await whoIsAsked(ask, host, now.getTime());
  if (!asked || asked.userId !== host.owner_user_id || !(await stillInOrg(db, host))) {
    return NOT_THE_OWNER;
  }

  return { owner: Owner.Yes, ...asked };
}
