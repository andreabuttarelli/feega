import { describe, expect, it } from 'vitest';
import { Limit } from '../../../../packages/cloud-limit/src';
import { Denial, type Allowance, type Facts } from './abuse';
import { CapHit } from './caps';
import { limitPayloadOf, recapOf, type Viewer } from './limit-recap';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 24, 12, 0);
const FREE: Allowance = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: true };
const PAID: Allowance = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 12, skipsAccountAge: true, onCloudPlan: true };
const TIER_50: Allowance = { ...PAID, concurrentPerUser: 3, dailyHoursPerUser: 18 };
const LADDER = [{ allowance: PAID, priceEur: 20, credits: 2000, creditHours: 100, storeProduct: 'app.feega.mobile.credits.s.monthly' }, { allowance: TIER_50, priceEur: 50, credits: 5000, creditHours: 250, storeProduct: 'app.feega.mobile.credits.m.monthly' }];
const OWNER: Viewer = { canBuy: true, askNames: [] };
const NAMES = { p1: 'leads', p2: 'bakery' };

const facts = (over: Partial<Facts & { sessions: { startedAtMs: number; stoppedAtMs: number | null; projectId: string }[]; live: { createdBy: string; orgId: string; projectId: string }[] }> = {}) => ({
  account: { emailConfirmed: true, createdAtMs: NOW - 48 * HOUR },
  allowance: FREE,
  userId: 'ada',
  orgId: 'org',
  live: [],
  sessions: [
    { startedAtMs: NOW - 5 * HOUR, stoppedAtMs: NOW - 3 * HOUR, projectId: 'p1' },
    { startedAtMs: NOW - 3 * HOUR, stoppedAtMs: NOW - HOUR, projectId: 'p2' }
  ],
  paused: false,
  nowMs: NOW,
  ...over
});

describe('the recap behind a limit', () => {
  it('counts the hours of the last day and the projects that used most', () => {
    const recap = recapOf(facts());

    expect(recap.usedMs).toBe(4 * HOUR);
    expect(recap.allowedMs).toBe(4 * HOUR);
    expect(recap.top).toEqual([{ projectId: 'p1', ms: 2 * HOUR }, { projectId: 'p2', ms: 2 * HOUR }]);
  });

  it('lists the machines the person has on', () => {
    const recap = recapOf(facts({ live: [{ createdBy: 'ada', orgId: 'org', projectId: 'p1' }, { createdBy: 'bob', orgId: 'org', projectId: 'p2' }] }));

    expect(recap.running).toEqual(['p1']);
  });
});

describe('the limit payload', () => {
  const input = { recap: recapOf(facts()), retryAtMs: NOW + 7 * HOUR, current: FREE, ladder: LADDER, names: NAMES, viewer: OWNER };

  it('offers the plan when it lifts the hours that were hit', () => {
    expect(limitPayloadOf({ ...input, why: Denial.LimitDaily })).toMatchObject({ limit: Limit.Day, offer: { hoursPerDay: 12, machines: 2, priceEur: 20, credits: 2000 }, freesAtMs: NOW + 7 * HOUR, top: [{ name: 'leads', ms: 2 * HOUR }, { name: 'bakery', ms: 2 * HOUR }] });
  });

  it('offers nothing on the top plan', () => {
    expect(limitPayloadOf({ ...input, why: Denial.LimitDaily, current: TIER_50 })?.offer).toBeNull();
  });

  it('offers nothing for the money cap, whatever the plan', () => {
    expect(limitPayloadOf({ ...input, why: CapHit.Daily })).toMatchObject({ limit: Limit.Money, offer: null });
  });

  it('offers credits when they ran out', () => {
    expect(limitPayloadOf({ ...input, why: Denial.OutOfCredits })).toMatchObject({ limit: Limit.Credits, offer: { hoursPerDay: 12 } });
  });

  it('says nothing for a refusal that is not a limit', () => {
    expect(limitPayloadOf({ ...input, why: Denial.Paused })).toBeNull();
  });
});

describe('the next step up', () => {
  const input = { recap: recapOf(facts()), retryAtMs: NOW + HOUR, ladder: LADDER, names: NAMES, viewer: OWNER };

  it('offers the tier above for a person already on the first tier', () => {
    expect(limitPayloadOf({ ...input, why: Denial.LimitDaily, current: PAID })?.offer).toMatchObject({ hoursPerDay: 18, machines: 3, priceEur: 50 });
  });

  it('offers nothing at the top tier', () => {
    expect(limitPayloadOf({ ...input, why: Denial.LimitConcurrent, current: TIER_50 })?.offer).toBeNull();
  });
});
