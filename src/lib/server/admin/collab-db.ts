import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import type { CollabRaw, CollabSource } from './stats-collab';

const COLLAB_USE = SERVICE_ROLE_USES.find((use) => use.path.startsWith('src/lib/server/admin/collab-db.ts'));

const PAGE_SIZE = 1000;
const MAX_PAGES = 100;

type Row = Record<string, string | null>;
type Query = PromiseLike<{ data: Row[] | null; error: unknown }> & { order: (column: string) => Query; range: (from: number, to: number) => Query };
type Db = { from: (table: string) => { select: (columns: string) => Query } };

async function rowsOf(table: string, columns: string, order: string): Promise<Row[]> {
  if (!COLLAB_USE) {
    throw new Error('admin collaboration service role use not declared');
  }

  const db = createServiceRoleDb(COLLAB_USE) as unknown as Db;
  const rows: Row[] = [];

  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await db.from(table).select(columns).order(order).range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error || data === null) {
      throw error ?? new Error(`${table} returned nothing`);
    }

    rows.push(...data);
    if (data.length < PAGE_SIZE) {
      break;
    }
  }

  return rows;
}

const text = (value: string | null) => value as string;

async function read(): Promise<CollabRaw> {
  const [sessions, members, comments, invites, orgMembers, profiles] = await Promise.all([
    rowsOf('share_sessions', 'id, org_id, host_user_id, visitor_role, visibility, started_at, closed_at, team_project_id', 'started_at'),
    rowsOf('share_members', 'session_id, user_id, role, joined_at', 'joined_at'),
    rowsOf('share_comments', 'id, session_id, author_id, created_at', 'created_at'),
    rowsOf('orgs_invites', 'org_id, email, created_at, accepted_at, expires_at', 'created_at'),
    rowsOf('orgs_members', 'org_id, user_id', 'created_at'),
    rowsOf('profiles', 'id, email, created_at', 'created_at')
  ]);

  return {
    sessions: sessions.map((row) => ({ id: text(row.id), orgId: text(row.org_id), hostId: text(row.host_user_id), visitorRole: text(row.visitor_role), visibility: text(row.visibility), startedAt: text(row.started_at), closedAt: row.closed_at, teamProjectId: row.team_project_id })),
    members: members.map((row) => ({ sessionId: text(row.session_id), userId: text(row.user_id), role: text(row.role), joinedAt: text(row.joined_at) })),
    comments: comments.map((row) => ({ id: text(row.id), sessionId: text(row.session_id), authorId: text(row.author_id), createdAt: text(row.created_at) })),
    invites: invites.map((row) => ({ orgId: text(row.org_id), email: text(row.email), createdAt: text(row.created_at), acceptedAt: row.accepted_at, expiresAt: text(row.expires_at) })),
    orgMembers: orgMembers.map((row) => ({ orgId: text(row.org_id), userId: text(row.user_id) })),
    profiles: profiles.map((row) => ({ id: text(row.id), email: text(row.email ?? ''), createdAt: text(row.created_at) }))
  };
}

export const collabDb: CollabSource = { read };
