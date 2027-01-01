import type { SupabaseClient } from '@supabase/supabase-js';
import { isFresh } from '$lib/cloud/links';
import { canSee, peopleOf, type Person, type Visibility } from '$lib/server/cloud/sessions';
import type { Surface } from './store';

export type PresenceLine = { userId: string; name: string; avatar: string | null; surface: Surface; device: string | null; since: string };

export type ProjectEntry = {
  id: string;
  name: string;
  framework: string | null;
  repo: string | null;
  branch: string | null;
  lastOpenedAt: string;
  lastEditedAt: string | null;
  lastEditedBy: { id: string; name: string; avatar: string | null } | null;
  presence: PresenceLine[];
  links: { live: number; viewers: number };
  liveLinkId: string | null;
  sandbox: string | null;
  carryReadyAt?: string | null;
};

type ProjectRow = {
  id: string;
  name: string;
  framework: string | null;
  repo: string | null;
  branch: string | null;
  last_opened_at: string;
  last_edited_at: string | null;
  last_edited_by: string | null;
  last_edited_by_name: string | null;
  carry_ready_at?: string | null;
  personal_of?: string | null;
};

type PresenceRow = { project_id: string; user_id: string; user_name: string; surface: Surface; device: string | null; since: string; last_seen_at: string };

type SessionRow = { id: string; team_project_id: string; last_seen_at: string | null; visibility: Visibility; host_user_id: string };

type SandboxRow = { project_id: string; state: string };

type MemberRow = { session_id: string };

const LIVE = 'live';

const ID_CHUNK = 100;

type Result = { data: unknown; error: { message: string } | null };

async function rowsOf<T>(table: string, result: PromiseLike<Result>): Promise<T[]> {
  const settled = await result;
  if (settled.error) {
    throw new Error(`projects list: ${table}: ${settled.error.message}`);
  }

  return (settled.data ?? []) as T[];
}

async function rowsIn<T>(table: string, ids: string[], ask: (chunk: string[]) => PromiseLike<Result>): Promise<T[]> {
  const chunks: string[][] = [];
  for (let from = 0; from < ids.length; from += ID_CHUNK) {
    chunks.push(ids.slice(from, from + ID_CHUNK));
  }

  const pages = await Promise.all(chunks.map((chunk) => rowsOf<T>(table, ask(chunk))));

  return pages.flat();
}

function group<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  }

  return groups;
}

const lineOf = (people: Map<string, Person>) => (row: PresenceRow): PresenceLine => ({ userId: row.user_id, name: row.user_name, avatar: people.get(row.user_id)?.avatar ?? null, surface: row.surface, device: row.device, since: row.since });

const activityOf = (entry: ProjectEntry): number => Math.max(new Date(entry.lastOpenedAt).getTime(), entry.lastEditedAt ? new Date(entry.lastEditedAt).getTime() : 0);

function orderOf(a: ProjectEntry, b: ProjectEntry): number {
  const busy = Number(b.presence.length > 0) - Number(a.presence.length > 0);

  return busy || activityOf(b) - activityOf(a);
}

export async function projectsOf(orgId: string, userId: string, db: SupabaseClient, now: Date = new Date()): Promise<ProjectEntry[]> {
  const rows = await rowsOf<ProjectRow>('team_projects', db.from('team_projects').select('*').eq('org_id', orgId));
  const projects = rows.filter((row) => !row.personal_of);
  if (!projects.length) {
    return [];
  }

  const ids = projects.map((project) => project.id);
  const [presence, sessions, sandboxes] = await Promise.all([
    rowsIn<PresenceRow>('project_presence', ids, (chunk) => db.from('project_presence').select('*').eq('org_id', orgId).in('project_id', chunk)),
    rowsIn<SessionRow>('share_sessions', ids, (chunk) => db.from('share_sessions').select('id, team_project_id, last_seen_at, visibility, host_user_id').eq('org_id', orgId).eq('status', LIVE).gte('expires_at', now.toISOString()).in('team_project_id', chunk)),
    rowsIn<SandboxRow>('cloud_sandboxes', ids, (chunk) => db.from('cloud_sandboxes').select('project_id, state').eq('org_id', orgId).in('project_id', chunk))
  ]);
  const members = await rowsIn<MemberRow>('share_members', sessions.map((session) => session.id), (chunk) => db.from('share_members').select('session_id').in('session_id', chunk).is('removed_at', null));
  const known = [...new Set([...presence.map((row) => row.user_id), ...projects.flatMap((project) => (project.last_edited_by ? [project.last_edited_by] : []))])];
  const people = await peopleOf(db, known);
  const activeByProject = group(presence.filter((row) => isFresh(row.last_seen_at, now)), (row) => row.project_id);
  const sessionsByProject = group(sessions.filter((session) => session.last_seen_at !== null && canSee(session, userId)), (session) => session.team_project_id);
  const sandboxByProject = new Map(sandboxes.map((row) => [row.project_id, row.state]));
  const viewersBySession = group(members, (member) => member.session_id);

  const entries = projects.map((project): ProjectEntry => {
    const live = sessionsByProject.get(project.id) ?? [];

    return {
      id: project.id,
      name: project.name,
      framework: project.framework,
      repo: project.repo,
      branch: project.branch,
      lastOpenedAt: project.last_opened_at,
      lastEditedAt: project.last_edited_at,
      lastEditedBy: project.last_edited_by ? { id: project.last_edited_by, name: project.last_edited_by_name ?? '', avatar: people.get(project.last_edited_by)?.avatar ?? null } : null,
      presence: (activeByProject.get(project.id) ?? []).map(lineOf(people)),
      liveLinkId: live[0]?.id ?? null,
      sandbox: sandboxByProject.get(project.id) ?? null,
      carryReadyAt: project.carry_ready_at ?? null,
      links: { live: live.length, viewers: live.reduce((total, session) => total + (viewersBySession.get(session.id)?.length ?? 0), 0) }
    };
  });

  return entries.sort(orderOf);
}
