import { env } from '$env/dynamic/private';
import { ADMIN_PATH, type AdminCommand } from '../../../../packages/share-protocol/src/admin';
import { relayKey } from './relay-key';
import { Audience, signToken } from './token';

const DEFAULT_RELAY = 'https://relay.feega.link';
const TOKEN_TTL_S = 60;
const MS_PER_SECOND = 1000;
const WEB_APP = 'web';

type Target = { id: string; org_id: string };

export async function commandRelay(host: Target, command: AdminCommand): Promise<boolean> {
  const key = relayKey();
  if (!key) {
    return false;
  }

  const exp = Math.floor(Date.now() / MS_PER_SECOND) + TOKEN_TTL_S;
  const token = await signToken({ sid: host.id, role: 'host', sub: WEB_APP, org: host.org_id, exp, aud: Audience.Admin }, key);

  try {
    const response = await fetch(`${env.RELAY_HTTP_URL || DEFAULT_RELAY}${ADMIN_PATH}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(command) });

    return response.ok;
  } catch {
    return false;
  }
}
