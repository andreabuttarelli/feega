import type { SupabaseClient } from '@supabase/supabase-js';
import { HostAction, verifyProof } from '../../../../packages/share-protocol/src/host-proof';
import { parseHostProjects } from './host-projects';
import { saveHostProjects } from './host-projects-store';
import { visitorOrigin } from './hosts';
import type { HostRow } from './host-registry';
import { peopleClaimOf } from './people-limit';
import { relayKey } from './relay-key';
import { Audience, signToken } from './token';

export enum Link {
  Token = 'token',
  Refused = 'refused',
  Waiting = 'waiting',
  RemoteOff = 'remote_off',
  Revoked = 'revoked',
  NotConfigured = 'not_configured',
  BadProjects = 'bad_projects'
}

export const HOST_TOKEN_TTL_S = 10 * 60;
const MS_PER_SECOND = 1000;

export type LinkAsk = { id: string; proof: string; version?: string | null; platform?: string | null; projects?: unknown };

export type LinkResult = { link: Link.Token; token: string; origin: string; expiresIn: number } | { link: Exclude<Link, Link.Token> };

function failure(error: { message: string }): Error {
  return new Error(`host link: ${error.message}`);
}

export async function issueHostToken(db: SupabaseClient, ask: LinkAsk, now: Date): Promise<LinkResult> {
  const { data, error } = await db.from('hosts').select('*').eq('id', ask.id).maybeSingle();
  if (error) {
    throw failure(error);
  }

  const host = data as HostRow | null;
  if (!host?.public_key || !(await verifyProof(host.public_key, ask.proof, host.id, HostAction.Token, now.getTime()))) {
    return { link: Link.Refused };
  }
  if (host.revoked_at) {
    return { link: Link.Revoked };
  }
  if (host.paired_at === null) {
    return { link: Link.Waiting };
  }

  const projects = ask.projects === undefined ? undefined : parseHostProjects(ask.projects);
  if (projects === null) {
    return { link: Link.BadProjects };
  }

  const seen = await db.from('hosts').update({ last_seen_at: now.toISOString(), version: ask.version ?? host.version, platform: ask.platform ?? host.platform }).eq('id', host.id);
  if (seen.error) {
    throw failure(seen.error);
  }
  if (projects !== undefined) {
    await saveHostProjects(db, host, projects, now);
  }
  if (host.remote_enabled === false) {
    return { link: Link.RemoteOff };
  }

  const key = relayKey();
  if (!key) {
    return { link: Link.NotConfigured };
  }

  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + HOST_TOKEN_TTL_S;
  const token = await signToken({ sid: host.id, role: 'host', sub: host.owner_user_id, org: host.org_id, exp, aud: Audience.Host, perm: true, ...(await peopleClaimOf(db, host.org_id)) }, key);

  return { link: Link.Token, token, origin: visitorOrigin(host.id), expiresIn: HOST_TOKEN_TTL_S };
}
