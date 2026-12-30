import { EDITOR_NOT_YET, HOST_VISIT_COOKIE } from '../../../../packages/share-protocol/src/visitor';
import { Audience, signToken, type RelayKey } from './token';

export enum EditorGate {
  Open = 'open',
  NotYet = 'not_yet',
  Offline = 'offline',
  Unreachable = 'unreachable'
}

type Probe = { sid: string; origin: string; secret: RelayKey; userId: string; orgId: string; now: Date; fetch: typeof fetch };

const PROBE_PATH = '/';
const TOKEN_TTL_S = 60;
const TIMEOUT_MS = 4000;
const MS_PER_SECOND = 1000;
const HTTP_UNAVAILABLE = 503;
const HTTP_BAD_GATEWAY = 502;

export async function editorGateOf({ sid, origin, secret, userId, orgId, now, fetch: get }: Probe): Promise<EditorGate> {
  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + TOKEN_TTL_S;
  const token = await signToken({ sid, role: 'viewer', sub: userId, org: orgId, exp, aud: Audience.Visitor }, secret);

  try {
    const response = await get(`${origin}${PROBE_PATH}`, { redirect: 'manual', headers: { cookie: `${HOST_VISIT_COOKIE}=${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.ok) {
      await response.body?.cancel();

      return EditorGate.Open;
    }
    if (response.status === HTTP_UNAVAILABLE) {
      await response.body?.cancel();

      return EditorGate.Offline;
    }
    if (response.status === HTTP_BAD_GATEWAY) {
      const message = await response.text().catch(() => '');

      return message.includes(EDITOR_NOT_YET) ? EditorGate.NotYet : EditorGate.Unreachable;
    }
    await response.body?.cancel();

    return EditorGate.Unreachable;
  } catch {
    return EditorGate.Unreachable;
  }
}
