import { HOST_VISIT_COOKIE } from '../../../../packages/share-protocol/src/visitor';
import { Audience, signToken, type RelayKey } from './token';

export enum RelayView {
  Closed = 'closed',
  Answering = 'answering',
  Unreachable = 'unreachable'
}

type Probe = { sid: string; origin: string; secret: RelayKey; now: Date; fetch: typeof fetch };

const PROBE_PATH = '/robots.txt';
const PROBE_USER = 'feega-probe';
const PROBE_ORG = 'probe';
const TOKEN_TTL_S = 60;
const TIMEOUT_MS = 8000;
const MS_PER_SECOND = 1000;
const REDIRECT_FROM = 300;
const REDIRECT_TO = 400;

function backToWebPage(response: Response, sid: string): boolean {
  if (response.status < REDIRECT_FROM || response.status >= REDIRECT_TO) {
    return false;
  }

  const location = response.headers.get('location');
  if (!location) {
    return false;
  }

  const target = new URL(location, 'http://relay.invalid');

  return target.pathname === `/s/${sid}` && !target.searchParams.has('offline');
}

export async function relayViewOf({ sid, origin, secret, now, fetch: get }: Probe): Promise<RelayView> {
  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + TOKEN_TTL_S;
  const token = await signToken({ sid, role: 'viewer', sub: PROBE_USER, org: PROBE_ORG, exp, aud: Audience.Visitor }, secret);

  try {
    const response = await get(`${origin}${PROBE_PATH}`, { redirect: 'manual', headers: { cookie: `${HOST_VISIT_COOKIE}=${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    await response.body?.cancel();

    return backToWebPage(response, sid) ? RelayView.Closed : RelayView.Answering;
  } catch {
    return RelayView.Unreachable;
  }
}
