import type { SupabaseClient } from '@supabase/supabase-js';
import { enrol, type HostRow } from './host-registry';
import { visitorAuthUrl } from './hosts';
import { relayKey } from './relay-key';
import { mintOwnerGrant, ownerGrantSecret } from './owner-grant';
import { peopleOf, type VisitorRole } from './sessions';
import { Audience, signToken } from './token';

export const TICKET_TTL_S = 60;
export const CLIENT_TOKEN_TTL_S = 10 * 60;

const MS_PER_SECOND = 1000;
const HOME = '/';

export type Attach = { url: string; hostKey: string | null; ownerGrant: string | null };

export async function attachTo(db: SupabaseClient, host: HostRow, userId: string, role: VisitorRole, device?: string): Promise<Attach | null> {
  const key = relayKey();
  if (!key) {
    return null;
  }

  await enrol(db, host, userId, role);

  const person = (await peopleOf(db, [userId])).get(userId);
  const now = Math.floor(Date.now() / MS_PER_SECOND);
  const claims = { sid: host.id, role, sub: userId, org: host.org_id, exp: now + TICKET_TTL_S, sx: now + CLIENT_TOKEN_TTL_S, aud: Audience.Auth, name: person?.name, ...(person?.avatar && { avatar: person.avatar }), ...(device !== undefined && { device }) };
  const token = await signToken(claims, key);
  const fragment = host.public_key ? `#hk=${host.public_key}` : '';

  return { url: `${visitorAuthUrl(host.id, token, HOME)}${fragment}`, hostKey: host.public_key ?? null, ownerGrant: await ownerGrantFor(host, userId, now * MS_PER_SECOND) };
}

async function ownerGrantFor(host: HostRow, userId: string, nowMs: number): Promise<string | null> {
  const secret = ownerGrantSecret();

  return secret && host.public_key && host.owner_user_id === userId ? mintOwnerGrant(secret, { hostId: host.id, userId }, nowMs) : null;
}
