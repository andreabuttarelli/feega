import { HOST_VISIT_COOKIE } from '../../../../packages/share-protocol/src/visitor';
import { Audience, signToken, type RelayKey } from './token';

export enum RelayView {
  Closed = 'closed',
  Answering = 'answering',
  HostMissing = 'host_missing',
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
const HOST_OFFLINE = 503;

function webPageOf(response: Response, sid: string): URL | null {
  if (response.status < REDIRECT_FROM || response.status >= REDIRECT_TO) {
    return null;
  }

  const location = response.headers.get('location');
  const target = location ? new URL(location, 'http://relay.invalid') : null;

  return target?.pathname === `/s/${sid}` ? target : null;
}

function viewOf(response: Response, sid: string): RelayView {
  const page = webPageOf(response, sid);
  if (page) {
    return page.searchParams.has('offline') ? RelayView.HostMissing : RelayView.Closed;
  }

  return response.status === HOST_OFFLINE ? RelayView.HostMissing : RelayView.Answering;
}

export async function relayViewOf({ sid, origin, secret, now, fetch: get }: Probe): Promise<RelayView> {
  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + TOKEN_TTL_S;
  const token = await signToken({ sid, role: 'viewer', sub: PROBE_USER, org: PROBE_ORG, exp, aud: Audience.Visitor }, secret);

  try {
    const response = await get(`${origin}${PROBE_PATH}`, { redirect: 'manual', headers: { cookie: `${HOST_VISIT_COOKIE}=${token}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    await response.body?.cancel();

    return viewOf(response, sid);
  } catch {
    return RelayView.Unreachable;
  }
}
