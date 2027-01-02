import type { SupabaseClient } from '@supabase/supabase-js';
import type { OrgRole } from '$lib/org-roles';
import { mayManageHost } from './host-access';
import type { HostProject } from './host-projects';
import { readHostProjects } from './host-projects-store';
import type { HostMemberRow, HostRow } from './host-registry';
import { peopleOf } from './sessions';
import type { VisitorRole } from './sessions';

export const ONLINE_WINDOW_MS = 3 * 60 * 1000;
export const MACHINE_NAME_MAX = 200;

export type MachinePerson = { userId: string; name: string; avatar: string | null; role: VisitorRole };

export type Machine = {
  id: string;
  name: string;
  kind: HostRow['kind'];
  owner: Omit<MachinePerson, 'role'>;
  online: boolean;
  lastSeenAt: string | null;
  platform: string | null;
  version: string | null;
  projectId: string | null;
  people: MachinePerson[];
  canManage: boolean;
  isOwner: boolean;
  paired: boolean;
  remote: boolean;
  projects?: HostProject[];
};

export type Viewer = { orgId: string; userId: string; orgRole: OrgRole | null };

const UNKNOWN_PERSON = { name: 'Unknown', avatar: null };

function failure(error: { message: string }): Error {
  return new Error(`machines: ${error.message}`);
}

export function machineName(raw: unknown): string | null {
  const name = typeof raw === 'string' ? raw.trim() : '';

  return name.length > 0 && name.length <= MACHINE_NAME_MAX ? name : null;
}

export async function renameHost(db: SupabaseClient, host: Pick<HostRow, 'id'>, name: string): Promise<void> {
  const { error } = await db.from('hosts').update({ name }).eq('id', host.id);
  if (error) {
    throw failure(error);
  }
}

export async function setHostShared(db: SupabaseClient, host: Pick<HostRow, 'id'>, shared: boolean): Promise<void> {
  const { error } = await db.from('hosts').update({ shared }).eq('id', host.id);
  if (error) {
    throw failure(error);
  }
}

export async function setHostRemote(db: SupabaseClient, host: Pick<HostRow, 'id'>, remote: boolean): Promise<void> {
  const { error } = await db.from('hosts').update({ remote_enabled: remote }).eq('id', host.id);
  if (error) {
    throw failure(error);
  }
}

async function rowsOf<T>(read: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await read;
  if (error) {
    throw failure(error);
  }

  return (data ?? []) as T[];
}

export async function listMachines(db: SupabaseClient, viewer: Viewer, now: Date): Promise<Machine[]> {
  const hosts = await rowsOf<HostRow>(db.from('hosts').select('*').eq('org_id', viewer.orgId).is('revoked_at', null).order('created_at', { ascending: true }));
  const members = hosts.length ? await rowsOf<HostMemberRow>(db.from('host_members').select('*').in('host_id', hosts.map((host) => host.id)).is('removed_at', null)) : [];
  const people = await peopleOf(db, [...new Set([...hosts.map((host) => host.owner_user_id), ...members.map((member) => member.user_id)])]);
  const projects = await readHostProjects(db, hosts.filter((host) => host.owner_user_id === viewer.userId).map((host) => host.id));
  const person = (userId: string) => ({ userId, ...(people.get(userId) ?? UNKNOWN_PERSON) });

  return hosts.map((host) => {
    const isOwner = host.owner_user_id === viewer.userId;
    const machine: Machine = {
      id: host.id,
      name: host.name,
      kind: host.kind,
      owner: person(host.owner_user_id),
      online: host.last_seen_at !== null && now.getTime() - Date.parse(host.last_seen_at) <= ONLINE_WINDOW_MS,
      lastSeenAt: host.last_seen_at,
      platform: host.platform ?? null,
      version: host.version ?? null,
      projectId: host.project_id ?? null,
      people: members.filter((member) => member.host_id === host.id).map((member) => ({ ...person(member.user_id), role: member.role })),
      canManage: mayManageHost(host, viewer.userId, viewer.orgRole),
      isOwner,
      paired: host.paired_at !== null,
      remote: host.remote_enabled !== false
    };
    if (isOwner) {
      machine.projects = projects.get(host.id) ?? [];
    }

    return machine;
  });
}
