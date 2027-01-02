import { Zone, clockOf } from '$lib/credits-clock';
import { GITHUB_CONNECT_ENDPOINT } from '$lib/github-account/status';
import { envPathOf, sandboxPathOf } from '$lib/projects/paths';
import type { AppChoice } from '../../../../packages/share-protocol/src/apps';
import type { LimitPayload } from '../../../../packages/cloud-limit/src';
import { ProblemKind, type Problem } from './boot-view';
import { appNotice, failureText, type AppReport, type Failure } from './sandbox-failure';

export enum Phase {
  Opening = 'opening',
  Slow = 'slow',
  Ready = 'ready',
  NoApp = 'ready-no-app',
  Warning = 'warning',
  Asleep = 'asleep',
  Failed = 'failed',
  Blocked = 'blocked'
}

export enum Action {
  None = 'none',
  OpenEditor = 'open_editor',
  Stay = 'stay',
  Wake = 'wake',
  Retry = 'retry',
  Swap = 'swap',
  ConnectGithub = 'connect_github',
  Dashboard = 'dashboard',
  EnvVars = 'env_vars',
  Upgrade = 'upgrade',
  BuyCredits = 'buy_credits'
}

export type ViewInput = { state: string | null; warnInMs: number | null; member: boolean; opening?: boolean; settled?: boolean; tryingAgain?: boolean; gaveUp?: boolean; phaseMs?: number; failure?: Failure; app?: AppReport; sid?: string | null };

export type CreditsInput = { state: string | null; creditsOutUntilMs: number | null; nowMs: number; savedBranch?: string | null };

const BRANCH_IN_LINK = /\/tree\/(.+)$/;

export const branchOf = (linkUrl: string | null | undefined): string | null => (linkUrl ? (BRANCH_IN_LINK.exec(linkUrl)?.[1] ?? null) : null);

export function creditsNoticeOf({ state, creditsOutUntilMs, nowMs, savedBranch = null }: CreditsInput): string | null {
  if (state === null || !SERVING.has(state) || creditsOutUntilMs === null) {
    return null;
  }

  const where = savedBranch ? ` Your work is on ${savedBranch}.` : '';
  if (nowMs >= creditsOutUntilMs) {
    return `Your credits are out and your work is not saved yet, so this cloud project stays on. Get a monthly plan to keep it, or save your work.${where}`;
  }

  return `Your credits are out. This cloud project stays on until ${clockOf(creditsOutUntilMs, nowMs, Zone.Local)}, then sleeps once your work is safe. Get a monthly plan to keep working.${where}`;
}

export type CapInput = { state: string | null; capStopsAtMs: number | null; stoppedByCap: boolean; nowMs: number };

export function capNoticeOf({ state, capStopsAtMs, stoppedByCap, nowMs }: CapInput): string | null {
  if (state !== null && SERVING.has(state) && capStopsAtMs !== null) {
    return `Your team reached its usage limit. This cloud project stays on until ${clockOf(capStopsAtMs, nowMs, Zone.Local)}, then sleeps once your work is safe. Ask a team admin to raise the limit to keep working.`;
  }
  if (state === 'stopped' && stoppedByCap) {
    return 'This cloud project was stopped because your team reached its usage limit. Your work was saved first. Ask a team admin to raise the limit, then open it again.';
  }

  return null;
}

export type Swap = { projectId: string; label: string };

export type View = { phase: Phase; message: string; action: Action; href?: string; errorId?: string; swap?: Swap; apps?: AppChoice[]; limit?: LimitPayload };

export type Reply = { status: number; body: Record<string, unknown> };

const MS_PER_SECOND = 1000;
const LIVE = 'Your project is live.';
const HOST_OFFLINE = 'Host offline. Read only.';
const SERVER_ERROR_FROM = 500;
const CLIENT_ERROR_FROM = 400;
const REFUSED = 'refused';
const ERROR_ID = /^[0-9a-f]{16}$/;
const PROJECTS_PATH = '/app/projects';
const VARIABLE_TOKEN = '{variable}';
const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]*$/;
const ANONYMOUS_VARIABLE = 'A variable';
const BILLING_PATH = '/app/settings/billing';
const DOWNLOAD_URL = 'https://www.feega.app/download';
const BACKOFF_BASE_MS = 2000;
const BACKOFF_MAX_MS = 30_000;

export const SLOW_PHASE_MS = 90 * MS_PER_SECOND;
export const STOPPING_SLOW_MS = 180 * MS_PER_SECOND;
const NOT_OPENED = 'This did not open.';
const TRYING_AGAIN = 'trying again';
const ADDRESS_POLL_MS = 300;
const BOOT_POLL_MS = 700;
const STEADY_POLL_MS = 4000;

const STAGE_MESSAGE: Record<string, string> = {
  creating: 'creating your cloud project',
  installing: 'fetching the repository',
  starting: 'installing and starting',
  stopping: 'saving your last changes, then opening'
};

export enum Ask {
  Steady = 'steady',
  Opening = 'opening'
}

export function pollMsOf(state: string | null, ask: Ask = Ask.Steady): number {
  if (state && state in STAGE_MESSAGE) {
    return BOOT_POLL_MS;
  }

  return ask === Ask.Opening ? ADDRESS_POLL_MS : STEADY_POLL_MS;
}
const STARTING_APP = 'starting the app';
const EDITOR_PHASE = 'opening the editor';
const OPENING_MESSAGE = 'creating your cloud project';
const EARLY_STATES: ReadonlySet<string> = new Set(['installing', 'starting']);
const SERVING: ReadonlySet<string> = new Set(['running', 'warning']);

type Entry = { message: string; action: Action };

const blocked = (message: string, action: Action = Action.None): Entry => ({ message, action });

const BY_ERROR: Record<string, Entry> = {
  github_not_connected: blocked('Connect GitHub to open this project', Action.ConnectGithub),
  view_only: blocked('You are not a member of this project. Ask its team for edit access.', Action.Dashboard),
  project_not_found: blocked('This project does not exist or you cannot see it.', Action.Dashboard),
  invalid_project: blocked('This project link is not valid.', Action.Dashboard),
  project_has_no_repo: blocked('This project has no repository to open.', Action.Dashboard),
  sandbox_not_configured: blocked('Cloud projects are not set up yet.')
};

const BY_REFUSAL: Record<string, Entry> = {
  out_of_credits: blocked("You used this month's credits.", Action.BuyCredits),
  needs_plan: blocked('Cloud projects run your app in the browser from any device, part of Feega Cloud.', Action.Upgrade),
  not_allowed: blocked('Feega Cloud is not enabled for your team.'),
  killed: blocked('Cloud projects are switched off by Feega right now.'),
  unconfigured: blocked('Cloud projects are not set up yet, so none can start.'),
  cap_daily: blocked('Your team reached its daily limit for cloud projects. Try again tomorrow.'),
  cloud_full: blocked('Cloud is full for today.'),
  no_machines: blocked('Feega Cloud is full right now. Your work is saved. Try again in a few minutes.'),
  cap_monthly: blocked('Your team reached its monthly limit for cloud projects.'),
  email_unconfirmed: blocked('Confirm your email to open a cloud project.'),
  account_too_new: blocked('Cloud projects open 24 hours after sign-up, or right away on Feega Cloud.'),
  too_many_starts: blocked('This project failed to start three times in a row. Try again in a few minutes.'),
  unsaved_changes: blocked('Another cloud project has unsaved changes. Save them, then try again.'),
  no_commit: blocked('This project has no commit to open yet.'),
  paused_review: blocked('Cloud projects are paused for your account while we review its use.'),
  limit_concurrent: blocked('You have reached the number of cloud projects that can run at once. Stop one first.'),
  limit_daily: blocked('You used your hours for cloud projects today. Try again later.'),
  env_unreadable: blocked(`${VARIABLE_TOKEN} is unreadable. Replace it in Environment variables.`, Action.EnvVars)
};

const unknownRefusal = (why: string): Entry => blocked(`Not available right now (${why.replace('_', ' ')}).`);
const UNKNOWN_CLIENT_ERROR = blocked('This request was refused.', Action.Dashboard);
const TRANSIENT: Entry = { message: 'That did not work.', action: Action.Retry };

const asleep = (member: boolean): View => (member ? { phase: Phase.Asleep, message: 'Paused to save resources. Wake it to keep editing.', action: Action.Wake } : { phase: Phase.Asleep, message: HOST_OFFLINE, action: Action.None });

function baseViewOf({ state, warnInMs, member, opening, settled = true, tryingAgain, gaveUp = false, failure, app = null, sid = null }: ViewInput): View {
  if (state !== null && EARLY_STATES.has(state) && sid && app?.early) {
    return { phase: Phase.Ready, message: LIVE, action: Action.OpenEditor };
  }
  if (state !== null && state in STAGE_MESSAGE) {
    return { phase: Phase.Opening, message: STAGE_MESSAGE[state], action: Action.None };
  }
  if (tryingAgain) {
    return { phase: Phase.Opening, message: TRYING_AGAIN, action: Action.None };
  }
  if (opening || !settled) {
    return { phase: Phase.Opening, message: OPENING_MESSAGE, action: Action.None };
  }
  if (state === 'failed' || gaveUp) {
    return { phase: Phase.Failed, message: failure ? failureText(failure) : NOT_OPENED, action: member ? Action.Retry : Action.None };
  }
  if (state !== null && SERVING.has(state) && warnInMs !== null) {
    return { phase: Phase.Warning, message: `Stops in ${Math.ceil(warnInMs / MS_PER_SECOND)} s`, action: member ? Action.Stay : Action.None };
  }
  if (state !== null && SERVING.has(state) && app?.state === 'starting' && !(sid && app.early)) {
    return { phase: Phase.Opening, message: STARTING_APP, action: Action.None };
  }
  if (state !== null && SERVING.has(state) && app?.state === 'down') {
    const apps = member ? (app.apps ?? []) : [];

    return { phase: Phase.NoApp, message: apps.length ? `This repository holds ${apps.length} apps. Pick the one to open.` : (appNotice(app) ?? ''), action: Action.OpenEditor, ...(sid && { href: `/s/${sid}` }), ...(apps.length && { apps }) };
  }
  if (state !== null && SERVING.has(state)) {
    return { phase: Phase.Ready, message: LIVE, action: Action.OpenEditor };
  }

  return asleep(member);
}

export function viewOf(input: ViewInput): View {
  const view = baseViewOf(input);
  const slowAfterMs = input.state === 'stopping' ? STOPPING_SLOW_MS : SLOW_PHASE_MS;
  if (view.phase !== Phase.Opening || view.message === TRYING_AGAIN || (input.phaseMs ?? 0) <= slowAfterMs) {
    return view;
  }

  return { phase: Phase.Slow, message: `Still ${view.message}. This is taking longer than usual.`, action: input.member ? Action.Retry : Action.None };
}

function blockedView(entry: Entry, projectId: string, detail = ''): View {
  const hrefOf: Partial<Record<Action, string>> = {
    [Action.ConnectGithub]: `${GITHUB_CONNECT_ENDPOINT}?next=${encodeURIComponent(sandboxPathOf(projectId))}`,
    [Action.Dashboard]: PROJECTS_PATH,
    [Action.EnvVars]: envPathOf(projectId),
    [Action.Upgrade]: BILLING_PATH,
    [Action.BuyCredits]: BILLING_PATH
  };
  const variable = VARIABLE_NAME.test(detail) ? `Variable ${detail}` : ANONYMOUS_VARIABLE;

  return { phase: Phase.Blocked, message: entry.message.replace(VARIABLE_TOKEN, variable), action: entry.action, href: hrefOf[entry.action] };
}

function errorIdOf(body: Record<string, unknown>): string | undefined {
  const candidate = body.errorId;

  return typeof candidate === 'string' && ERROR_ID.test(candidate) ? candidate : undefined;
}

type Named = { id: string; name: string };

const namedOf = (value: unknown): Named | null => {
  const { id, name } = (value ?? {}) as Partial<Named>;

  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
};

const isLimit = (value: unknown): value is LimitPayload => typeof value === 'object' && value !== null;

function swapView(rival: Named, openName: string): View {
  return { phase: Phase.Blocked, message: `${rival.name} is running with other people in it.`, action: Action.Swap, swap: { projectId: rival.id, label: `Stop ${rival.name} and open ${openName}` } };
}

export function noticeOf(body: Record<string, unknown>, openName: string): string | null {
  const paused = namedOf(body.paused);

  return paused ? `${paused.name} was paused to open ${openName}` : null;
}

export function problemOf(reply: Reply | null, projectId: string, openName = ''): View | null {
  if (reply === null) {
    return { phase: Phase.Failed, ...TRANSIENT };
  }

  const { status, body } = reply;
  if (body.outcome === REFUSED) {
    const why = String(body.why);
    const rival = namedOf(body.rival);
    if (why === 'limit_concurrent' && rival) {
      return swapView(rival, openName);
    }

    const blocked = blockedView(BY_REFUSAL[why] ?? unknownRefusal(why), projectId, typeof body.detail === 'string' ? body.detail : '');

    return isLimit(body.limit) ? { ...blocked, limit: body.limit } : blocked;
  }

  const known = typeof body.error === 'string' ? BY_ERROR[body.error] : undefined;
  if (known) {
    return blockedView(known, projectId);
  }
  if (status >= SERVER_ERROR_FROM) {
    return { phase: Phase.Failed, ...TRANSIENT, errorId: errorIdOf(body) };
  }
  if (status >= CLIENT_ERROR_FROM) {
    return blockedView(UNKNOWN_CLIENT_ERROR, projectId);
  }

  return null;
}

export const backoffMs = (failures: number): number => Math.min(BACKOFF_BASE_MS * 2 ** failures, BACKOFF_MAX_MS);

export type Boot = { phase: string; problem: Problem | null };

const FAILED_PHASE = 'failed';
const GITHUB_LABEL = 'Connect GitHub';
const ENV_LABEL = 'Environment variables';
const CREDITS_LABEL = 'See plans';
const CHOOSE_TITLE = 'Choose an app';
const EDITOR_LABEL = 'Open the editor anyway';

const TITLE_OF: Partial<Record<Phase, string>> = {
  [Phase.NoApp]: 'The app is not running',
  [Phase.Failed]: 'Could not start',
  [Phase.Slow]: 'Taking longer than usual',
  [Phase.Blocked]: 'Cannot open',
  [Phase.Asleep]: 'Paused'
};

const RETRY_LABEL: Partial<Record<Action, string>> = { [Action.Retry]: 'Try again', [Action.Wake]: 'Wake' };

function actionOf(view: View, waitMs: number): Problem['action'] {
  if (view.action === Action.OpenEditor && view.href) {
    return { kind: ProblemKind.Link, label: EDITOR_LABEL, href: view.href };
  }

  if (view.action === Action.ConnectGithub && view.href) {
    return { kind: ProblemKind.Link, label: GITHUB_LABEL, href: view.href };
  }

  if (view.action === Action.EnvVars && view.href) {
    return { kind: ProblemKind.Link, label: ENV_LABEL, href: view.href };
  }

  if (view.action === Action.BuyCredits && view.href) {
    return { kind: ProblemKind.Link, label: CREDITS_LABEL, href: view.href };
  }

  if (view.action === Action.Swap && view.swap) {
    return { kind: ProblemKind.Retry, label: view.swap.label, disabled: false };
  }

  const label = RETRY_LABEL[view.action];
  if (!label) {
    return null;
  }

  const waiting = view.action === Action.Retry && waitMs > 0;

  return { kind: ProblemKind.Retry, label: waiting ? `Try again in ${Math.ceil(waitMs / MS_PER_SECOND)} s` : label, disabled: waiting };
}

const UPGRADE_TITLE = 'Open any GitHub repo instantly, no computer needed';

export function bootOf(view: View, waitMs: number): Boot | null {
  if (view.phase === Phase.Ready) {
    return { phase: EDITOR_PHASE, problem: null };
  }
  if (view.phase === Phase.Opening) {
    return { phase: view.message, problem: null };
  }

  if (view.action === Action.Upgrade && view.href) {
    return { phase: FAILED_PHASE, problem: { title: UPGRADE_TITLE, cause: view.message, action: null, offer: { upgradeHref: view.href, computerHref: DOWNLOAD_URL } } };
  }

  const title = view.apps?.length ? CHOOSE_TITLE : TITLE_OF[view.phase];
  if (!title) {
    return null;
  }

  return { phase: FAILED_PHASE, problem: { title, cause: view.message, errorId: view.errorId, action: actionOf(view, waitMs), ...(view.apps?.length && { choices: view.apps }) } };
}

const ENTERS: ReadonlySet<Phase> = new Set([Phase.Ready, Phase.Warning]);

export type EnterInput = { view: View; sid: string | null; replace: (href: string) => void };

export function enterEditor({ view, sid, replace }: EnterInput): boolean {
  if (!ENTERS.has(view.phase) || !sid) {
    return false;
  }

  replace(`/s/${sid}`);

  return true;
}
