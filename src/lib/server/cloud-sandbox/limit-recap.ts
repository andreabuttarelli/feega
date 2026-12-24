import { Limit, type LimitPayload } from '../../../../packages/cloud-limit/src';
import { Denial, insideDay, usedMs, type Allowance, type Facts } from './abuse';
import { CapHit } from './caps';
import { HOUR_MS } from './limits';
import type { TierStep } from '$lib/server/cloud/plan';

export type Viewer = LimitPayload['viewer'];

export type Recap = { usedMs: number; allowedMs: number; top: { projectId: string; ms: number }[]; running: string[]; allowedMachines: number };

type Input = Pick<Facts, 'allowance' | 'userId' | 'sessions' | 'nowMs'> & { live: { createdBy: string; projectId?: string }[] };

const LIMIT_OF: Partial<Record<Denial | CapHit, Limit>> = {
  [Denial.LimitDaily]: Limit.Day,
  [Denial.LimitConcurrent]: Limit.Machines,
  [Denial.OutOfCredits]: Limit.Credits,
  [CapHit.Daily]: Limit.Money,
  [CapHit.Monthly]: Limit.Money
};

export function recapOf({ allowance, userId, sessions, live, nowMs }: Input): Recap {
  const byProject = new Map<string, number>();
  for (const span of sessions) {
    if (span.projectId) {
      byProject.set(span.projectId, (byProject.get(span.projectId) ?? 0) + insideDay(span, nowMs));
    }
  }

  const top = [...byProject].map(([projectId, ms]) => ({ projectId, ms })).filter((one) => one.ms > 0).sort((a, b) => b.ms - a.ms);
  const running = live.filter((one) => one.createdBy === userId && one.projectId).map((one) => one.projectId as string);

  return { usedMs: usedMs(sessions, nowMs), allowedMs: allowance.dailyHoursPerUser * HOUR_MS, top, running, allowedMachines: allowance.concurrentPerUser };
}

const LIFTS: Record<Limit, (current: Allowance, next: Allowance) => boolean> = {
  [Limit.Day]: (current, next) => next.dailyHoursPerUser > current.dailyHoursPerUser,
  [Limit.Machines]: (current, next) => next.concurrentPerUser > current.concurrentPerUser,
  [Limit.Credits]: () => true,
  [Limit.Money]: () => false
};

type PayloadInput = { why: Denial | CapHit; recap: Recap; retryAtMs: number | null; current: Allowance; ladder: readonly TierStep[]; names: Record<string, string>; viewer: Viewer };

export function limitPayloadOf({ why, recap, retryAtMs, current, ladder, names, viewer }: PayloadInput): LimitPayload | null {
  const limit = LIMIT_OF[why];
  if (limit === undefined) {
    return null;
  }

  const named = (projectId: string) => names[projectId] ?? projectId;
  const day = limit === Limit.Day;
  const next = ladder.find((step) => LIFTS[limit](current, step.allowance));

  return {
    limit,
    usedMs: day ? recap.usedMs : null,
    allowedMs: day ? recap.allowedMs : null,
    machines: limit === Limit.Machines ? { allowed: recap.allowedMachines, running: recap.running.map((projectId) => ({ projectId, name: named(projectId) })) } : null,
    freesAtMs: day ? retryAtMs : null,
    top: limit === Limit.Machines ? [] : recap.top.map((one) => ({ name: named(one.projectId), ms: one.ms })),
    offer: next ? { hoursPerDay: next.allowance.dailyHoursPerUser, machines: next.allowance.concurrentPerUser, priceEur: next.priceEur, credits: next.credits, creditHours: next.creditHours, storeProduct: next.storeProduct } : null,
    viewer
  };
}
