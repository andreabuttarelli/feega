import type { SupabaseClient } from '@supabase/supabase-js';
import { isFresh } from '$lib/cloud/links';
import { visitorOrigin } from '$lib/server/cloud/hosts';
import { sessionById, startSession, Visibility, type SessionRow } from '$lib/server/cloud/sessions';
import { peopleClaimOf } from '$lib/server/cloud/people-limit';
import { Audience, signToken } from '$lib/server/cloud/token';
import { firstAnswering, hostIsGone, viewOfHost } from '$lib/server/cloud/hosted';
import { RelayView } from '$lib/server/cloud/relay-probe';
import { NEVER_HOSTED_MS } from './limits';
import type { SharePort } from './service';

const MS_PER_SECOND = 1000;
const LIVE = 'live';
const CLOSED = 'closed';
const NEVER_HOSTED_READ = 200;
const NEVER_HOSTED_CLOSED = 20;

export type RelayClose = (session: SessionRow, now: Date) => Promise<void>;

async function audienceOf(db: SupabaseClient, projectId: string): Promise<Visibility> {
  const { data, error } = await db.from('team_projects').select('*').eq('id', projectId).maybeSingle();
  if (error) {
    throw new Error(`sandbox share: ${error.message}`);
  }

  return (data as { personal_of?: string | null } | null)?.personal_of ? Visibility.Own : Visibility.Org;
}

type HiddenShares = (projectId: string) => Promise<string[]>;

const NONE_HIDDEN: HiddenShares = async () => [];

export function sharesDb(db: SupabaseClient, secret: string, closeRelay: RelayClose, hiddenOf = NONE_HIDDEN): SharePort {
  return {
    async hosting(projectId, nowMs, except) {
      const { data } = await db.from('share_sessions').select('id, last_seen_at, expires_at').eq('team_project_id', projectId).eq('status', LIVE).gte('expires_at', new Date(nowMs).toISOString());
      const seen = ((data ?? []) as { id: string; last_seen_at: string | null }[]).filter((row) => row.id !== except && isFresh(row.last_seen_at, new Date(nowMs)));
      const hidden = new Set(seen.length === 0 ? [] : await hiddenOf(projectId));

      return firstAnswering(secret)(seen.map((row) => row.id).filter((id) => !hidden.has(id)));
    },

    async neverHosted(nowMs) {
      const { data } = await db.from('share_sessions').select('id, team_project_id').eq('status', LIVE).is('last_seen_at', null).lt('started_at', new Date(nowMs - NEVER_HOSTED_MS).toISOString()).order('started_at', { ascending: true }).limit(NEVER_HOSTED_READ);
      const cloud = ((data ?? []) as { id: string; team_project_id: string | null }[]).filter((row) => row.team_project_id !== null).slice(0, NEVER_HOSTED_CLOSED);
      const gone = await Promise.all(cloud.map((row) => hostIsGone(secret, row.id)));

      return cloud.filter((_row, index) => gone[index]).map((row) => row.id);
    },

    async visitors(sid, exceptUserId) {
      const { data } = await db.from('share_members').select('user_id').eq('session_id', sid).neq('user_id', exceptUserId).is('removed_at', null);

      return (data ?? []).length;
    },

    async session(sid) {
      const row = await sessionById(db, sid);

      return row ? { sid: row.id, url: visitorOrigin(row.id), expiresAtMs: Date.parse(row.expires_at), ended: row.status !== LIVE, own: row.visibility === Visibility.Own } : null;
    },

    async start({ orgId, hostId, projectName, projectId, spaceId }, nowMs) {
      const row = await startSession(db, { orgId, hostId, projectName, visitorRole: 'editor', visibility: await audienceOf(db, spaceId ?? projectId), teamProjectId: projectId, now: new Date(nowMs) });

      return { sid: row.id, url: visitorOrigin(row.id), expiresAtMs: Date.parse(row.expires_at), ended: false, own: row.visibility === Visibility.Own };
    },

    async touch(sid, nowMs) {
      await db.from('share_sessions').update({ last_seen_at: new Date(nowMs).toISOString() }).eq('id', sid);
    },

    async close(sid, nowMs) {
      const now = new Date(nowMs);
      const { error } = await db.from('share_sessions').update({ status: CLOSED, closed_at: now.toISOString() }).eq('id', sid).eq('status', LIVE);
      if (error) {
        throw new Error(`sandbox share: ${error.message}`);
      }

      const row = await sessionById(db, sid);
      if (row) {
        await closeRelay(row, now).catch(() => undefined);
      }
    },

    async closed(sid) {
      return (await viewOfHost(secret, sid)) === RelayView.Closed;
    },

    async hostUp(sid) {
      return (await viewOfHost(secret, sid)) !== RelayView.HostMissing;
    },

    hostToken: async ({ sid, orgId, hostId, expMs }) => signToken({ sid, role: 'host', sub: hostId, org: orgId, exp: Math.floor(expMs / MS_PER_SECOND), aud: Audience.Host, ...(await peopleClaimOf(db, orgId)) }, secret)
  };
}
