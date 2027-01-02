import type { SupabaseClient } from '@supabase/supabase-js';
import type { HostProject } from './host-projects';
import { isSid } from './sid';
import type { VisitorRole } from './sessions';

export type HostRow = {
  id: string;
  org_id: string;
  owner_user_id: string;
  name: string;
  kind: 'own' | 'cloud';
  platform: string | null;
  version: string | null;
  shared: boolean;
  revoked_at: string | null;
  last_seen_at: string | null;
  project_id?: string | null;
  public_key?: string | null;
  paired_at?: string | null;
  remote_enabled?: boolean;
  pairing_code?: string | null;
  projects?: HostProject[] | null;
  created_at?: string;
};

export type HostMemberRow = { host_id: string; org_id: string; user_id: string; role: VisitorRole; removed_at: string | null };

function failure(error: { message: string }): Error {
  return new Error(`hosts: ${error.message}`);
}

export async function hostFor(db: SupabaseClient, id: string, orgId: string): Promise<HostRow | null> {
  if (!isSid(id)) {
    return null;
  }

  const { data, error } = await db.from('hosts').select('*').eq('id', id).eq('org_id', orgId).maybeSingle();
  if (error) {
    throw failure(error);
  }

  return (data as HostRow | null) ?? null;
}

export async function memberOf(db: SupabaseClient, hostId: string, userId: string): Promise<HostMemberRow | null> {
  const { data, error } = await db.from('host_members').select('*').eq('host_id', hostId).eq('user_id', userId).maybeSingle();
  if (error) {
    throw failure(error);
  }

  return (data as HostMemberRow | null) ?? null;
}

export async function enrol(db: SupabaseClient, host: HostRow, userId: string, role: VisitorRole): Promise<void> {
  const { error } = await db.from('host_members').upsert({ host_id: host.id, org_id: host.org_id, user_id: userId, role }, { ignoreDuplicates: true });
  if (error) {
    throw failure(error);
  }
}
