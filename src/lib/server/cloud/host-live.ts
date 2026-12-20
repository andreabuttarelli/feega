import type { SupabaseClient } from '@supabase/supabase-js';
import { AdminOp } from '../../../../packages/share-protocol/src/admin';
import { commandRelay } from './relay-admin';
import type { VisitorRole } from './sessions';

type Target = { id: string; org_id: string };

const LOWERED_ROLE: VisitorRole = 'viewer';

function failure(error: { message: string }): Error {
  return new Error(`host live: ${error.message}`);
}

async function hostsOf(db: SupabaseClient, orgId: string): Promise<Target[]> {
  const { data, error } = await db.from('hosts').select('id, org_id').eq('org_id', orgId);
  if (error) {
    throw failure(error);
  }

  return (data ?? []) as Target[];
}

async function markRemoved(db: SupabaseClient, host: Target, userId: string, removedAt: string | null, role: VisitorRole): Promise<void> {
  const { data } = await db.from('host_members').select('user_id').eq('host_id', host.id).eq('user_id', userId).maybeSingle();
  const write = data ? db.from('host_members').update({ removed_at: removedAt, role }).eq('host_id', host.id).eq('user_id', userId) : db.from('host_members').insert({ host_id: host.id, org_id: host.org_id, user_id: userId, role, removed_at: removedAt });

  const { error } = await write;
  if (error) {
    throw failure(error);
  }
}

export async function dropMember(db: SupabaseClient, orgId: string, userId: string): Promise<void> {
  for (const host of await hostsOf(db, orgId)) {
    await markRemoved(db, host, userId, new Date().toISOString(), LOWERED_ROLE).catch(() => undefined);
    await commandRelay(host, { op: AdminOp.Kick, userId });
  }
}

export async function lowerMember(db: SupabaseClient, orgId: string, userId: string): Promise<void> {
  for (const host of await hostsOf(db, orgId)) {
    await commandRelay(host, { op: AdminOp.Role, userId, role: LOWERED_ROLE });
  }
}

export async function setHostRole(db: SupabaseClient, host: Target, userId: string, role: VisitorRole): Promise<boolean> {
  await markRemoved(db, host, userId, null, role);
  await commandRelay(host, { op: AdminOp.Restore, userId });

  return commandRelay(host, { op: AdminOp.Role, userId, role });
}

export async function removeHostMember(db: SupabaseClient, host: Target, userId: string): Promise<boolean> {
  await markRemoved(db, host, userId, new Date().toISOString(), LOWERED_ROLE);

  return commandRelay(host, { op: AdminOp.Kick, userId });
}

export async function revokeHost(db: SupabaseClient, host: Target): Promise<boolean> {
  const { error } = await db.from('hosts').update({ revoked_at: new Date().toISOString() }).eq('id', host.id);
  if (error) {
    throw failure(error);
  }

  return commandRelay(host, { op: AdminOp.Revoke });
}

export const HOST_IDLE_REVOKE_DAYS = 30;
const MS_PER_DAY = 86_400_000;

export async function revokeStaleHosts(db: SupabaseClient, now: Date): Promise<string[]> {
  const cutoff = new Date(now.getTime() - HOST_IDLE_REVOKE_DAYS * MS_PER_DAY).toISOString();
  const seen = await db.from('hosts').select('id, org_id').is('revoked_at', null).lt('last_seen_at', cutoff);
  const never = await db.from('hosts').select('id, org_id').is('revoked_at', null).is('last_seen_at', null).lt('created_at', cutoff);
  const failed = seen.error ?? never.error;
  if (failed) {
    throw failure(failed);
  }

  const stale = [...((seen.data ?? []) as Target[]), ...((never.data ?? []) as Target[])];
  for (const host of stale) {
    await revokeHost(db, host);
  }

  return stale.map((host) => host.id);
}
