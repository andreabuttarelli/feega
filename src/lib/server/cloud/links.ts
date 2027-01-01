import type { SupabaseClient } from '@supabase/supabase-js';
import { isOpenable, LinkAccess, LinkRelation, LinkStatus, LINKS_LIMIT, statusOf, type Link } from '$lib/cloud/links';
import { LinkKind } from '$lib/cloud/link-kind';
import { namesOf, Visibility, type SessionRow } from './sessions';

const FETCH_CAP = 200;

enum Rank {
  Live,
  Offline,
  Rest
}

type Membership = { session_id: string; role: 'viewer' | 'editor'; removed_at: string | null };

function failure(error: { message: string }): Error {
  return new Error(`cloud links: ${error.message}`);
}

function rank(link: Link): number {
  if (!isOpenable(link)) {
    return Rank.Rest;
  }

  return link.status === LinkStatus.Live ? Rank.Live : Rank.Offline;
}

function byValidThenRecent(a: Link, b: Link): number {
  const validity = rank(a) - rank(b);
  if (validity !== 0) {
    return validity;
  }

  return a.startedAt < b.startedAt ? 1 : -1;
}

async function hostedBy(db: SupabaseClient, userId: string): Promise<SessionRow[]> {
  const { data, error } = await db.from('share_sessions').select('*').eq('host_user_id', userId).order('started_at', { ascending: false }).limit(FETCH_CAP);
  if (error) {
    throw failure(error);
  }

  return (data ?? []) as SessionRow[];
}

async function membershipsOf(db: SupabaseClient, userId: string): Promise<Membership[]> {
  const { data, error } = await db.from('share_members').select('session_id, role, removed_at').eq('user_id', userId).limit(FETCH_CAP);
  if (error) {
    throw failure(error);
  }

  return (data ?? []) as Membership[];
}

async function sessionsIn(db: SupabaseClient, ids: string[]): Promise<SessionRow[]> {
  if (!ids.length) {
    return [];
  }

  const { data, error } = await db.from('share_sessions').select('*').in('id', ids);
  if (error) {
    throw failure(error);
  }

  return (data ?? []) as SessionRow[];
}

async function orgsOf(db: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await db.from('orgs_members').select('org_id').eq('user_id', userId);
  if (error) {
    throw failure(error);
  }

  return new Set(((data ?? []) as { org_id: string }[]).map((row) => row.org_id));
}

type SharedRow = SessionRow & { visibility: Exclude<Visibility, Visibility.Own> };

const isShared = (row: SessionRow): row is SharedRow => row.visibility !== Visibility.Own;

export async function linksOf(db: SupabaseClient, userId: string, now: Date): Promise<Link[]> {
  const hosted = (await hostedBy(db, userId)).filter(isShared);
  const memberships = new Map((await membershipsOf(db, userId)).map((membership) => [membership.session_id, membership]));
  const hostedIds = new Set(hosted.map((row) => row.id));
  const opened = (await sessionsIn(db, [...memberships.keys()].filter((id) => !hostedIds.has(id)))).filter(isShared);
  const orgs = await orgsOf(db, userId);
  const names = await namesOf(db, [...new Set(opened.map((row) => row.host_user_id))]);

  const hostedLinks = hosted.map((row): Link => ({ ...describe(row, now), relation: LinkRelation.Hosted, hostName: null, role: 'host', access: LinkAccess.Open }));
  const openedLinks = opened.map((row): Link => {
    const membership = memberships.get(row.id)!;
    const orgGate = row.visibility === Visibility.Org && !orgs.has(row.org_id);
    const access = membership.removed_at || orgGate ? LinkAccess.Unavailable : LinkAccess.Open;

    return {
      ...describe(row, now),
      relation: LinkRelation.Opened,
      hostName: names.get(row.host_user_id) ?? null,
      role: membership.removed_at ? null : membership.role,
      access
    };
  });

  return [...hostedLinks, ...openedLinks].sort(byValidThenRecent).slice(0, LINKS_LIMIT);
}

function describe(row: SharedRow, now: Date) {
  return { id: row.id, name: row.project_name, kind: LinkKind.Live, visibility: row.visibility, status: statusOf(row, now), startedAt: row.started_at };
}
