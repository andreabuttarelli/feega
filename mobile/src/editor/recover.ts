import { OPEN_PATH, SERVING, STATUS_PATH, call } from '../cloud/open';
import type { Api } from '../transport/relay';
import { failureLine } from './lines';
import { SessionFailure } from './session';

const JOINED = 'joined';

export const STUCK_LINE = 'The editor did not open. Try again in a moment.';
const GONE_LINE = 'The machine stopped before the project opened. Try again.';
const ENDED_LINE = 'This session ended. Try again.';

export enum Check {
  Alive = 'alive',
  Gone = 'gone',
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

  const { state, sid: live } = status.body;
  if (typeof state === 'string') {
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

  if (check === Check.Offline) {
    return { move: Move.Fail, line: failureLine(SessionFailure.Offline) };
  }

  return canReopen ? { move: Move.Reopen, line: '' } : { move: Move.Fail, line: GONE_LINE };
}

export function afterEnded(canReopen: boolean): Decision {
  return canReopen ? { move: Move.Reopen, line: '' } : { move: Move.Fail, line: ENDED_LINE };
}

const LOGIN_PATHS = new Set(['/', '/login']);

export function leftForLogin(target: string, origins: readonly string[]): boolean {
  try {
    const url = new URL(target);

    return origins.includes(url.origin) && LOGIN_PATHS.has(url.pathname);
  } catch {
    return false;
  }
}
