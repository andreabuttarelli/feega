import type { SupabaseClient } from '@supabase/supabase-js';
import { OrgAction, rolesThatCan, SEAT_ROLES } from '$lib/org-roles';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { canSee, type Visibility } from '$lib/server/cloud/sessions';
import { projectsOf, type ProjectEntry } from '$lib/server/projects/list';
import { listingOf, presenceOfEntry, projectInfoOf } from './entry-ports';
import { placesOf, type PresenceRow, type SessionRow } from './places';
import { isOrgRole } from '$lib/org-roles';
import { env } from '$env/dynamic/private';
import { allowanceOf, creditsSwitchOf, planOf } from '$lib/server/cloud/plan';
import { boughtTierOf } from '$lib/server/cloud/bought-tier';
import type { LedgerRpc } from '$lib/server/ai-credits/ledger';
import { trialModeFor } from '$lib/server/ai-credits/trial-state';
import type { Account, Allowance } from '$lib/server/cloud-sandbox/abuse';
import type { CloudFacts } from './cloud-port';
import type { Caller, Place, Presence, ProjectInfo, ProjectsPort } from './ports';

const PORTS_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/mcp/ports-db.ts'));

type Rows = Record<string, any>[];
type Failure = { message: string } | null;
type Answer = PromiseLike<{ data: Rows | null; error: Failure }>;

type Query = {
  select: (columns: string) => Filter;
};

type Filter = Answer & {
  in: (column: string, values: string[]) => Filter;
  eq: (column: string, value: string) => Filter;
  gte: (column: string, value: string) => Filter;
  limit: (count: number) => Filter;
  order: (column: string, options: { ascending: boolean }) => Filter;
};

function serviceDb() {
  if (!PORTS_USE) {
    throw new Error('mcp ports service-role use not declared');
  }

  return createServiceRoleDb(PORTS_USE) as unknown as SupabaseClient;
}

function from(name: string): Query {
  if (!PORTS_USE) {
    throw new Error('mcp ports service-role use not declared');
  }

  return (createServiceRoleDb(PORTS_USE) as unknown as { from: (name: string) => Query }).from(name);
}

async function rowsOf(filter: Filter): Promise<Rows> {
  const { data, error } = await filter;
  if (error) {
    throw new Error(`mcp: ${error.message}`);
  }

  return data ?? [];
}

export async function dbOrgIds(userId: string): Promise<string[]> {
  const rows = await rowsOf(from('orgs_members').select('org_id').eq('user_id', userId).in('role', [...rolesThatCan(OrgAction.View)]));

  return rows.map((row) => row.org_id);
}

export async function dbEditOrgIds(userId: string): Promise<string[]> {
  const rows = await rowsOf(from('orgs_members').select('org_id').eq('user_id', userId).in('role', [...SEAT_ROLES]));

  return rows.map((row) => row.org_id);
}

async function projectsOfOrgs({ orgIds, userId }: Caller): Promise<{ orgId: string; entry: ProjectEntry }[]> {
  const db = serviceDb();
  const perOrg = await Promise.all(orgIds.map(async (orgId) => (await projectsOf(orgId, userId, db)).map((entry) => ({ orgId, entry }))));

  return perOrg.flat();
}

const byRecentEdit = (a: ProjectInfo, b: ProjectInfo) => (b.lastEditedAt ?? '').localeCompare(a.lastEditedAt ?? '');

export const dbProjects: ProjectsPort = {
  list: async (caller) => (await projectsOfOrgs(caller)).map(({ orgId, entry }) => listingOf(orgId, entry)).sort(byRecentEdit),

  find: async (caller, ref) => {
    const all = await projectsOfOrgs(caller);
    const found = all.find(({ entry }) => entry.id === ref) ?? all.find(({ entry }) => entry.name.toLowerCase() === ref.toLowerCase());

    return found ? projectInfoOf(found.orgId, found.entry) : null;
  },

  presence: async (project, { userId }): Promise<Presence[]> => {
    const entries = await projectsOf(project.orgId, userId, serviceDb());

    const entry = entries.find((candidate) => candidate.id === project.id);

    return entry ? presenceOfEntry(entry) : [];
  }
};

export async function dbCloudFacts(project: ProjectInfo, { userId }: Caller): Promise<CloudFacts | null> {
  const [member] = await rowsOf(from('orgs_members').select('role').eq('org_id', project.orgId).eq('user_id', userId).limit(1));
  if (!member || !isOrgRole(member.role)) {
    return null;
  }

  return { role: member.role, plan: await planOf(serviceDb(), project.orgId) };
}

type SharedRow = SessionRow & { visibility: Visibility; host_user_id: string };

export async function placesIn(db: unknown, project: ProjectInfo, { userId }: Caller): Promise<Place[]> {
  const table = (name: string) => (db as { from: (name: string) => Query }).from(name);
  const now = new Date();
  const [sessions, presence] = await Promise.all([
    rowsOf(table('share_sessions').select('id, last_seen_at, visibility, host_user_id').eq('team_project_id', project.id).eq('org_id', project.orgId).eq('status', 'live').gte('expires_at', now.toISOString())),
    rowsOf(table('project_presence').select('surface, last_seen_at').eq('project_id', project.id).eq('org_id', project.orgId))
  ]);

  const seen = (sessions as SharedRow[]).filter((session) => canSee(session, userId));

  return placesOf({ sessions: seen, presence: presence as PresenceRow[] }, now);
}

export const dbPlaces = (project: ProjectInfo, caller: Caller): Promise<Place[]> => placesIn({ from }, project, caller);

export async function dbAccountOf(userId: string): Promise<Account> {
  const { data, error } = await serviceDb().auth.admin.getUserById(userId);
  if (error || !data.user) {
    throw new Error(`mcp: no account for the caller (${error?.message ?? 'not found'})`);
  }

  return { emailConfirmed: Boolean(data.user.email_confirmed_at), createdAtMs: Date.parse(data.user.created_at) || Date.now() };
}

export async function dbAllowanceOf(orgId: string): Promise<Allowance> {
  const credits = creditsSwitchOf(env);
  const trial = await trialModeFor(serviceDb() as unknown as LedgerRpc, orgId, credits);

  return allowanceOf((await planOf(serviceDb(), orgId)).state, trial, credits, await boughtTierOf(serviceDb(), orgId));
}

export async function dbProjectName(projectId: string): Promise<string> {
  const [row] = await rowsOf(from('team_projects').select('name').eq('id', projectId).limit(1));

  return row?.name ?? projectId;
}
