import { OPEN_PATH, SERVING, STATUS_PATH, call } from '../cloud/open';
import type { Api } from '../transport/relay';
import { failureLine } from './lines';
import { SessionFailure } from './session';

const JOINED = 'joined';
const OK = 200;
const UNAUTHORIZED = 401;
const BOOTING: ReadonlySet<string> = new Set(['creating', 'installing', 'starting']);
const SIGN_IN_AGAIN = 'Sign in again to open this project.';

export const STUCK_LINE = 'The editor did not open. Try again in a moment.';
const GONE_LINE = 'The machine stopped before the project opened. Try again.';
const ENDED_LINE = 'This session ended. Try again.';

export enum Check {
  Alive = 'alive',
  Gone = 'gone',
  Unsure = 'unsure',
  SignedOut = 'signed-out',
  Offline = 'offline'
}

export enum Move {
  Wait = 'wait',
  Reopen = 'reopen',
  Fail = 'fail'
}

export type Decision = { move: Move; line: string };

export async function checkMachine(api: Api, projectId: string, sid: string): Promise<Check> {
  const status = await call(api, 'GET', `${STATUS_PATH}?project=${encodeURIComponent(projectId)}`);
  if (!status) {
    return Check.Offline;
  }

  if (status.status === UNAUTHORIZED) {
    return Check.SignedOut;
  }

  if (status.status !== OK) {
    return Check.Unsure;
  }

  const { state, sid: live } = status.body;
  if (typeof state === 'string') {
    if (BOOTING.has(state)) {
      return Check.Alive;
    }

    return SERVING.has(state) && live === sid ? Check.Alive : Check.Gone;
  }

  const open = await call(api, 'POST', OPEN_PATH, { project: projectId });
  if (!open) {
    return Check.Offline;
  }

  return open.body.outcome === JOINED && open.body.sid === sid ? Check.Alive : Check.Gone;
}

export function afterPatience(check: Check, canReopen: boolean): Decision {
  if (check === Check.Alive) {
    return { move: Move.Wait, line: '' };
  }

  if (check === Check.Unsure) {
    return { move: Move.Wait, line: '' };
  }

  if (check === Check.SignedOut) {
    return { move: Move.Fail, line: SIGN_IN_AGAIN };
  }

  if (check === Check.Offline) {
    return { move: Move.Fail, line: failureLine(SessionFailure.Offline) };
  }

  return canReopen ? { move: Move.Reopen, line: '' } : { move: Move.Fail, line: GONE_LINE };
}

export function afterEnded(canReopen: boolean): Decision {
  return canReopen ? { move: Move.Reopen, line: '' } : { move: Move.Fail, line: ENDED_LINE };
}

export const REOPEN_REST_MS = 60_000;

export const afterReady = (reopenedAt: number | null, now: number): Decision => afterEnded(reopenedAt === null || now - reopenedAt >= REOPEN_REST_MS);

const LOGIN_PATHS = new Set(['/', '/login']);
const OLD_SESSION_PREFIXES = ['/app/sandbox/', '/s/'];

export function leftForLogin(target: string, site: string): boolean {
  try {
    const url = new URL(target);

    return url.origin === site && (LOGIN_PATHS.has(url.pathname) || OLD_SESSION_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)));
  } catch {
    return false;
  }
}

export function withBack(url: string, back: string): string {
  if (!back) {
    return url;
  }

  return url.includes('#') ? `${url}&${back}` : `${url}#${back}`;
}
