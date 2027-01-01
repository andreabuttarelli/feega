import { ENTITLEMENT_OF_PRICE } from '$lib/credit-plans';
import type { MachineSize } from '$lib/machine-rates';
import { DAY_WINDOW_MS, HOUR_MS } from './limits';
import { leavesWindowAt, ranInMs, type Ran } from './time-ran';

export enum Denial {
  OutOfCredits = 'out_of_credits',
  NeedsPlan = 'needs_plan',
  EmailUnconfirmed = 'email_unconfirmed',
  AccountTooNew = 'account_too_new',
  Paused = 'paused_review',
  LimitConcurrent = 'limit_concurrent',
  LimitDaily = 'limit_daily'
}

export const ELIGIBILITY = { minAccountAgeMs: 24 * HOUR_MS } as const;

const LOWEST_PEOPLE = ENTITLEMENT_OF_PRICE[20].people;

export type Allowance = { concurrentPerUser: number; concurrentPerOrg: number; dailyHoursPerUser: number; skipsAccountAge: boolean; onCloudPlan: boolean; outOfCredits?: boolean; size?: MachineSize; peopleAtOnce?: number };

export type Account = { emailConfirmed: boolean; createdAtMs: number };

export type LiveSandbox = { createdBy: string; orgId: string; projectId?: string; personal?: boolean };

export type Span = Ran & { projectId?: string };

export type Facts = { account: Account; allowance: Allowance; userId: string; orgId: string; live: LiveSandbox[]; sessions: Span[]; paused: boolean; nowMs: number; personalOf?: string | null };

export type Gate = { open: true } | { open: false; why: Denial; retryAtMs: number | null };

export const insideDay = (span: Span, nowMs: number) => ranInMs(span, nowMs - DAY_WINDOW_MS, nowMs);

export const usedMs = (sessions: Span[], nowMs: number) => sessions.reduce((sum, span) => sum + insideDay(span, nowMs), 0);

const liveOf = ({ live, userId, orgId }: Facts) => {
  const projects = live.filter((one) => !one.personal);

  return {
    user: projects.filter((one) => one.createdBy === userId).length,
    org: projects.filter((one) => one.orgId === orgId).length
  };
};

function concurrentFull(facts: Facts): boolean {
  if (facts.personalOf) {
    const others = facts.live.filter(
      (one) => one.orgId === facts.orgId && one.personal === true && one.createdBy !== facts.userId
    ).length;

    return others >= (facts.allowance.peopleAtOnce ?? LOWEST_PEOPLE);
  }

  const counts = liveOf(facts);

  return counts.user >= facts.allowance.concurrentPerUser || counts.org >= facts.allowance.concurrentPerOrg;
}

function freesAt({ sessions, allowance, nowMs }: Facts): number | null {
  const limitMs = allowance.dailyHoursPerUser * HOUR_MS;
  let used = usedMs(sessions, nowMs);

  for (const span of [...sessions].sort((a, b) => a.startedAtMs - b.startedAtMs)) {
    used -= insideDay(span, nowMs);
    if (used < limitMs) {
      return leavesWindowAt(span, DAY_WINDOW_MS);
    }
  }

  return null;
}

const RULES: { why: Denial; breaks: (facts: Facts) => boolean; retryAtMs: (facts: Facts) => number | null }[] = [
  { why: Denial.OutOfCredits, breaks: ({ allowance }) => allowance.outOfCredits === true, retryAtMs: () => null },
  { why: Denial.NeedsPlan, breaks: ({ allowance }) => !allowance.onCloudPlan, retryAtMs: () => null },
  { why: Denial.EmailUnconfirmed, breaks: ({ account }) => !account.emailConfirmed, retryAtMs: () => null },
  {
    why: Denial.AccountTooNew,
    breaks: ({ account, allowance, nowMs }) => !allowance.skipsAccountAge && nowMs - account.createdAtMs < ELIGIBILITY.minAccountAgeMs,
    retryAtMs: ({ account }) => account.createdAtMs + ELIGIBILITY.minAccountAgeMs
  },
  { why: Denial.Paused, breaks: ({ paused }) => paused, retryAtMs: () => null },
  {
    why: Denial.LimitConcurrent,
    breaks: concurrentFull,
    retryAtMs: () => null
  },
  { why: Denial.LimitDaily, breaks: ({ sessions, allowance, nowMs }) => usedMs(sessions, nowMs) >= allowance.dailyHoursPerUser * HOUR_MS, retryAtMs: freesAt }
];

export function gateOf(facts: Facts): Gate {
  const rule = RULES.find((one) => one.breaks(facts));

  return rule ? { open: false, why: rule.why, retryAtMs: rule.retryAtMs(facts) } : { open: true };
}

export enum Takeover {
  Stop = 'stop',
  Ask = 'ask',
  Refuse = 'refuse'
}

enum Occupancy {
  Empty = 'empty',
  Visited = 'visited'
}

export type Rival = { id: string; projectId: string; startedAtMs: number; visitors: number };

export type Swap = { takeover: Takeover.Refuse } | { takeover: Takeover.Stop | Takeover.Ask; rival: Rival };

const TAKEOVER_OF: Record<Occupancy, Takeover.Stop | Takeover.Ask> = {
  [Occupancy.Empty]: Takeover.Stop,
  [Occupancy.Visited]: Takeover.Ask
};

const PRIORITY: Record<Takeover.Stop | Takeover.Ask, number> = { [Takeover.Stop]: 0, [Takeover.Ask]: 1 };

const takeoverOf = (rival: Rival) => TAKEOVER_OF[rival.visitors > 0 ? Occupancy.Visited : Occupancy.Empty];

function withoutOne(facts: Facts, rival: Rival): Facts {
  const at = facts.live.findIndex(
    (one) => !one.personal && one.createdBy === facts.userId && (one.projectId !== undefined ? one.projectId === rival.projectId : true)
  );
  if (at === -1) {
    return facts;
  }

  return { ...facts, live: facts.live.filter((_, index) => index !== at) };
}

export function swapOf(facts: Facts, rivals: Rival[]): Swap {
  if (facts.personalOf || !rivals.length) {
    return { takeover: Takeover.Refuse };
  }

  const [first] = [...rivals].sort((a, b) => PRIORITY[takeoverOf(a)] - PRIORITY[takeoverOf(b)] || a.startedAtMs - b.startedAtMs);
  if (!gateOf(withoutOne(facts, first)).open) {
    return { takeover: Takeover.Refuse };
  }

  return { takeover: takeoverOf(first), rival: first };
}
