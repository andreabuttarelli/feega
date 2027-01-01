import type { LimitPayload } from '../../../packages/cloud-limit/src';
import type { Api } from '../transport/relay';

export const AUTO_RETRIES = 2;
export const RETRY_WAIT_MS = 4000;
export const OPEN_LIMIT_MS = 180_000;
export const SLOW_AFTER_MS = 60_000;
export const CALL_LIMIT_MS = 10_000;
export const SLOW_LINE = 'This takes longer than usual';
export const OFFLINE_LINE = 'No connection. Check your internet and try again.';
const OFFLINE_STRIKES = 3;

const BOOT_POLL_MS = 700;
const STEADY_POLL_MS = 4000;
const SERVER_ERROR_FROM = 500;
const CLIENT_ERROR_FROM = 400;
const UNAUTHORIZED = 401;
const REFUSED = 'refused';
const JOINED = 'joined';
const NEEDS_PLAN = 'needs_plan';
const FAILED_STATE = 'failed';
export const OPEN_PATH = '/api/cloud/sandbox/open';
export const STOP_PATH = '/api/cloud/sandbox/stop';
export const STATUS_PATH = '/api/cloud/sandbox/status';

export enum Result {
  Ready = 'ready',
  NeedsPlan = 'needs-plan',
  Blocked = 'blocked',
  Cancelled = 'cancelled',
  Failed = 'failed'
}

export type Outcome = { result: Result.Ready; sid: string } | { result: Exclude<Result, Result.Ready>; line: string; limit?: LimitPayload };

export type Clock = { now(): number; sleep(ms: number): Promise<void> };

export enum Until {
  Running = 'running',
  Address = 'address'
}

export type Opening = { until?: Until; api: Api; projectId: string; app?: string; say(line: string): void; stage?(state: string | null): void; cancelled?(): boolean; clock: Clock };

type Reply = { status: number; body: Record<string, unknown> } | null;

const STARTING = 'Opening the project';
const TRYING_AGAIN = 'Trying again';
const OPENING_EDITOR = 'Opening the project';
const COULD_NOT_START = 'The project could not open. Try again in a moment.';
const TOO_LONG = 'This is taking longer than expected. The project is still opening. Try again to keep waiting.';

const STAGE_LINE: Record<string, string> = {
  creating: 'Getting the project ready',
  installing: 'Getting your files',
  starting: 'Almost there',
  stopping: 'Saving your last changes, then opening'
};

const STOPPING_STATE = 'stopping';
const STARTABLE: ReadonlySet<string> = new Set(['stopped', 'deleted']);

const BOOTING: ReadonlySet<string> = new Set(Object.keys(STAGE_LINE));
const ADDRESSED: ReadonlySet<string> = new Set(['creating', 'installing', 'starting']);
export const SERVING: ReadonlySet<string> = new Set(['running', 'warning']);

const REFUSAL_LINE: Record<string, string> = {
  not_allowed: 'Feega Cloud is not enabled for your team.',
  killed: 'Cloud is switched off by Feega right now.',
  unconfigured: 'Feega Cloud is not set up yet, so no project can open.',
  cap_daily: 'Your team reached its daily Cloud limit. Try again tomorrow.',
  cloud_full: 'Cloud is full for today.',
  no_machines: 'Cloud is busy right now. Your work is saved. Try again in a few minutes.',
  out_of_credits: "You used this month's credits.",
  cap_monthly: 'Your team reached its monthly Cloud limit.',
  email_unconfirmed: 'Confirm your email to open a project in Cloud.',
  account_too_new: 'Cloud opens 24 hours after sign-up.',
  too_many_starts: 'This project failed to start three times in a row. Try again in a few minutes.',
  unsaved_changes: 'Another Cloud project has unsaved changes. Save them, then try again.',
  no_commit: 'This project has no commit to open yet.',
  paused_review: 'Cloud is paused for your account while we review its use.',
  limit_concurrent: 'You have reached the number of projects that can run in Cloud at once. Stop one first.',
  limit_daily: 'You used your Cloud hours for today. Try again later.',
  env_unreadable: 'A variable is unreadable. Replace it in Environment variables on the web.'
};

const ERROR_LINE: Record<string, string> = {
  github_not_connected: 'Connect GitHub in Feega on the web, then try again.',
  view_only: 'You are not a member of this project. Ask its team for edit access.',
  project_not_found: 'This project does not exist or you cannot see it.',
  invalid_project: 'This project link is not valid.',
  project_has_no_repo: 'This project has no repository to open.',
  sandbox_not_configured: 'Feega Cloud is not set up yet.'
};

const SIGN_IN_AGAIN = 'Sign in again to open this project.';
const REFUSED_LINE = 'This request was refused.';

export async function call(api: Api, method: string, path: string, body?: Record<string, unknown>, limitMs = CALL_LIMIT_MS): Promise<Reply> {
  const headers: Record<string, string> = { authorization: `Bearer ${api.token}`, ...(body && { 'content-type': 'application/json' }) };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const lost = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no reply')), limitMs);
  });

  try {
    const answer = async () => {
      const reply = await api.send(`${api.base}${path}`, { method, headers, ...(body && { body: JSON.stringify(body) }) });

      return { reply, parsed: await reply.json().catch(() => ({})) };
    };
    const { reply, parsed } = await Promise.race([answer(), lost]);

    return { status: reply.status, body: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function refusalOf(reply: NonNullable<Reply>): Outcome | null {
  const { status, body } = reply;
  if (body.outcome === REFUSED && body.why === NEEDS_PLAN) {
    return { result: Result.NeedsPlan, line: '' };
  }

  if (body.outcome === REFUSED) {
    const why = String(body.why);

    const line = REFUSAL_LINE[why] ?? `Not available right now (${why.replaceAll('_', ' ')}).`;

    return typeof body.limit === 'object' && body.limit !== null ? { result: Result.Blocked, line, limit: body.limit as LimitPayload } : { result: Result.Blocked, line };
  }

  if (typeof body.error === 'string' && ERROR_LINE[body.error]) {
    return { result: Result.Blocked, line: ERROR_LINE[body.error] };
  }

  if (status === UNAUTHORIZED) {
    return { result: Result.Blocked, line: SIGN_IN_AGAIN };
  }

  return status >= CLIENT_ERROR_FROM && status < SERVER_ERROR_FROM ? { result: Result.Blocked, line: REFUSED_LINE } : null;
}

export async function stopMachine(api: Api, projectId: string): Promise<void> {
  await call(api, 'POST', STOP_PATH, { project: projectId });
}

const failedWith = (line: string): Outcome => ({ result: Result.Failed, line });

enum Phase {
  Open = 'open',
  Watch = 'watch'
}

export async function openCloud({ api, projectId, app, say, stage: seen, cancelled, clock, until = Until.Running }: Opening): Promise<Outcome> {
  let phase = Phase.Open;
  let retries = 0;
  let silent = 0;
  let lastStage = '';
  let movedAt = clock.now();

  say(STARTING);

  const retry = async (reason: string): Promise<Outcome | null> => {
    if (retries >= AUTO_RETRIES) {
      return failedWith(reason);
    }

    retries += 1;
    say(TRYING_AGAIN);
    await clock.sleep(RETRY_WAIT_MS);
    phase = Phase.Open;

    return null;
  };

  while (clock.now() - movedAt < OPEN_LIMIT_MS) {
    if (cancelled?.()) {
      return { result: Result.Cancelled, line: '' };
    }

    if (phase === Phase.Open) {
      const reply = await call(api, 'POST', OPEN_PATH, { project: projectId, ...(app && { app }) });
      const refusal = reply ? refusalOf(reply) : null;
      if (refusal) {
        return refusal;
      }

      silent = reply ? 0 : silent + 1;
      if (silent >= OFFLINE_STRIKES) {
        return failedWith(OFFLINE_LINE);
      }

      if (!reply || reply.status >= SERVER_ERROR_FROM) {
        const gaveUp = await retry(COULD_NOT_START);
        if (gaveUp) {
          return gaveUp;
        }

        continue;
      }

      if (reply.body.outcome === JOINED && typeof reply.body.sid === 'string') {
        say(OPENING_EDITOR);

        return { result: Result.Ready, sid: reply.body.sid };
      }

      phase = Phase.Watch;
      continue;
    }

    const reply = await call(api, 'GET', `${STATUS_PATH}?project=${encodeURIComponent(projectId)}`);
    silent = reply ? 0 : silent + 1;
    if (silent >= OFFLINE_STRIKES) {
      return failedWith(OFFLINE_LINE);
    }

    const state = typeof reply?.body.state === 'string' ? reply.body.state : null;
    seen?.(state);

    const sid = typeof reply?.body.sid === 'string' && reply.body.sid ? reply.body.sid : null;
    if (state && sid && (SERVING.has(state) || (until === Until.Address && ADDRESSED.has(state)))) {
      say(OPENING_EDITOR);

      return { result: Result.Ready, sid };
    }

    if (lastStage === STOPPING_STATE && state && STARTABLE.has(state)) {
      lastStage = '';
      phase = Phase.Open;

      continue;
    }

    if (state === FAILED_STATE) {
      const reason = typeof reply?.body.failedReason === 'string' && reply.body.failedReason ? reply.body.failedReason : COULD_NOT_START;
      const gaveUp = await retry(reason);
      if (gaveUp) {
        return gaveUp;
      }

      continue;
    }

    const stage = state ?? '';
    if (stage !== lastStage) {
      lastStage = stage;
      movedAt = clock.now();
    }

    say(clock.now() - movedAt >= SLOW_AFTER_MS ? SLOW_LINE : state && STAGE_LINE[state] ? STAGE_LINE[state] : STARTING);
    await clock.sleep(state && BOOTING.has(state) ? BOOT_POLL_MS : STEADY_POLL_MS);
  }

  return failedWith(TOO_LONG);
}

export const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };
