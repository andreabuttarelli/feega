import { env } from '$env/dynamic/private';
import { relayKey } from './relay-key';
import { Audience, signToken } from './token';
import type { SessionRow } from './sessions';

const DEFAULT_RELAY = 'https://relay.feega.link';
const CLOSE_PATH = '/close';
const TOKEN_TTL_S = 60;
const MS_PER_SECOND = 1000;

export async function closeOnRelay(session: Pick<SessionRow, 'id' | 'org_id' | 'host_user_id'>, now: Date): Promise<void> {
  const secret = relayKey();
  if (!secret) {
    return;
  }

  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + TOKEN_TTL_S;
  const token = await signToken({ sid: session.id, role: 'host', sub: session.host_user_id, org: session.org_id, exp, aud: Audience.Host }, secret);
  await fetch(`${env.RELAY_HTTP_URL || DEFAULT_RELAY}${CLOSE_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${token}` } });
}
