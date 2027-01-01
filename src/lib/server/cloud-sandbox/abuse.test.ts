import { describe, expect, it } from 'vitest';
import { Denial, ELIGIBILITY, Takeover, gateOf, swapOf, type Facts, type Rival } from './abuse';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const FREE = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: true };
const PAID = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 12, skipsAccountAge: true, onCloudPlan: true };

const facts = (over: Partial<Facts> = {}): Facts => ({
  account: { emailConfirmed: true, createdAtMs: NOW - 48 * HOUR },
  allowance: FREE,
  userId: 'ada',
  orgId: 'org',
  live: [],
  sessions: [],
  paused: false,
  nowMs: NOW,
  ...over
});

describe('the gate before a sandbox opens', () => {
  it('opens for a confirmed account older than the minimum age', () => {
    expect(gateOf(facts())).toEqual({ open: true });
  });

  it('refuses an org without a Cloud plan before anything else', () => {
    expect(gateOf(facts({ allowance: { ...FREE, onCloudPlan: false }, account: { emailConfirmed: false, createdAtMs: NOW } }))).toEqual({ open: false, why: Denial.NeedsPlan, retryAtMs: null });
  });

  it('says the credits are used up for a paid team that has none, not that it needs a plan', () => {
    expect(gateOf(facts({ allowance: { ...FREE, onCloudPlan: false, outOfCredits: true } }))).toEqual({ open: false, why: Denial.OutOfCredits, retryAtMs: null });
  });

  it('refuses an unconfirmed email with no retry time', () => {
    expect(gateOf(facts({ account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR } }))).toEqual({ open: false, why: Denial.EmailUnconfirmed, retryAtMs: null });
  });

  it('refuses a new free account until it is old enough', () => {
    const createdAtMs = NOW - 2 * HOUR;

    expect(gateOf(facts({ account: { emailConfirmed: true, createdAtMs } }))).toEqual({ open: false, why: Denial.AccountTooNew, retryAtMs: createdAtMs + ELIGIBILITY.minAccountAgeMs });
  });

  it('opens a new account right away on a paid plan', () => {
    expect(gateOf(facts({ allowance: PAID, account: { emailConfirmed: true, createdAtMs: NOW - HOUR } }))).toEqual({ open: true });
  });

  it('refuses a paused user or org', () => {
    expect(gateOf(facts({ paused: true }))).toEqual({ open: false, why: Denial.Paused, retryAtMs: null });
  });

  it('refuses a second live sandbox of the same user', () => {
    expect(gateOf(facts({ live: [{ createdBy: 'ada', orgId: 'org' }] }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('refuses a third live sandbox in the org', () => {
    const live = [
      { createdBy: 'bob', orgId: 'org' },
      { createdBy: 'eve', orgId: 'org' }
    ];

    expect(gateOf(facts({ live }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('ignores live sandboxes of other users and orgs', () => {
    expect(
      gateOf(
        facts({
          live: [
            { createdBy: 'bob', orgId: 'org' },
            { createdBy: 'eve', orgId: 'other' }
          ]
        })
      )
    ).toEqual({ open: true });
  });

  it('allows more concurrent sandboxes on a paid plan', () => {
    expect(gateOf(facts({ allowance: PAID, live: [{ createdBy: 'ada', orgId: 'org' }] }))).toEqual({ open: true });
  });

  it('refuses when the hours of the last day reach the allowance, and says when it frees up', () => {
    const sessions = [
      { startedAtMs: NOW - 20 * HOUR, stoppedAtMs: NOW - 17 * HOUR },
      { startedAtMs: NOW - 5 * HOUR, stoppedAtMs: NOW - 4 * HOUR }
    ];

    expect(gateOf(facts({ sessions }))).toEqual({ open: false, why: Denial.LimitDaily, retryAtMs: NOW - 20 * HOUR + 24 * HOUR });
  });

  it('counts a session still running up to now', () => {
    expect(gateOf(facts({ sessions: [{ startedAtMs: NOW - 5 * HOUR, stoppedAtMs: null }] }))).toMatchObject({ open: false, why: Denial.LimitDaily });
  });

  it('counts only the part of a session inside the last day', () => {
    const sessions = [{ startedAtMs: NOW - 25 * HOUR, stoppedAtMs: NOW - 22 * HOUR }];

    expect(gateOf(facts({ sessions }))).toEqual({ open: true });
  });

  it('opens when the day total is just under the allowance', () => {
    expect(gateOf(facts({ sessions: [{ startedAtMs: NOW - 10 * HOUR, stoppedAtMs: NOW - 6.5 * HOUR }] }))).toEqual({ open: true });
  });

  it('names the first rule that fails: eligibility before pause before limits', () => {
    const live = [{ createdBy: 'ada', orgId: 'org' }];

    expect(gateOf(facts({ paused: true, live, account: { emailConfirmed: false, createdAtMs: NOW } }))).toMatchObject({ why: Denial.EmailUnconfirmed });
    expect(gateOf(facts({ paused: true, live }))).toMatchObject({ why: Denial.Paused });
  });
});

const rival = (over: Partial<Rival> = {}): Rival => ({ id: 'r1', projectId: 'p1', startedAtMs: NOW - HOUR, visitors: 0, ...over });
const mine = { createdBy: 'ada', orgId: 'org' };

describe('what to do with a sandbox that blocks the next one', () => {
  it('stops the user own sandbox when nobody else is in it', () => {
    expect(swapOf(facts({ live: [mine] }), [rival()])).toEqual({ takeover: Takeover.Stop, rival: rival() });
  });

  it('asks before stopping one that has visitors', () => {
    const busy = rival({ visitors: 2 });

    expect(swapOf(facts({ live: [mine] }), [busy])).toEqual({ takeover: Takeover.Ask, rival: busy });
  });

  it('stops the oldest of the ones nobody is in', () => {
    const old = rival({ id: 'old', startedAtMs: NOW - 5 * HOUR });
    const recent = rival({ id: 'new', startedAtMs: NOW - HOUR });

    expect(swapOf(facts({ allowance: PAID, live: [mine, mine] }), [recent, old])).toMatchObject({ takeover: Takeover.Stop, rival: { id: 'old' } });
  });

  it('stops the empty one rather than asking about a busier older one', () => {
    const busyOld = rival({ id: 'busy', startedAtMs: NOW - 5 * HOUR, visitors: 1 });
    const emptyNew = rival({ id: 'empty', startedAtMs: NOW - HOUR });

    expect(swapOf(facts({ allowance: PAID, live: [mine, mine] }), [busyOld, emptyNew])).toMatchObject({ takeover: Takeover.Stop, rival: { id: 'empty' } });
  });

  it('refuses when the gate would still be closed with the rival gone', () => {
    const refusals = [facts({ live: [mine], paused: true }), facts({ live: [mine], account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR } })];

    for (const closed of refusals) {
      expect(swapOf(closed, [rival()])).toEqual({ takeover: Takeover.Refuse });
    }
  });

  it('refuses when the org is full of other people sandboxes', () => {
    const live = [mine, { createdBy: 'bob', orgId: 'org' }, { createdBy: 'eve', orgId: 'org' }];

    expect(swapOf(facts({ live }), [rival()])).toEqual({ takeover: Takeover.Refuse });
  });

  it('refuses when the user has no sandbox of their own to stop', () => {
    expect(swapOf(facts({ live: [{ createdBy: 'bob', orgId: 'org' }] }), [])).toEqual({ takeover: Takeover.Refuse });
  });
});

describe('the daily hours of a machine that is reused', () => {
  const at = (iso: string) => Date.parse(iso);
  const today = at('2026-12-24T09:00:00Z');
  const OWNER_ROWS = [
    { startedAtMs: at('2026-12-23T18:18:26Z'), stoppedAtMs: at('2026-12-23T22:20:26Z'), durationMs: 3_300_000 },
    { startedAtMs: at('2026-12-23T22:50:11Z'), stoppedAtMs: at('2026-12-24T08:46:11Z'), durationMs: 2_400_000 }
  ];

  it('counts the minutes the machine ran, not the time between its first start and its last stop', () => {
    expect(gateOf(facts({ allowance: PAID, nowMs: today, sessions: OWNER_ROWS }))).toEqual({ open: true });
  });

  it('still refuses when the minutes it ran reach the allowance', () => {
    const sessions = [{ startedAtMs: NOW - 20 * HOUR, stoppedAtMs: NOW - 2 * HOUR, durationMs: 13 * HOUR }];

    expect(gateOf(facts({ allowance: PAID, sessions }))).toMatchObject({ open: false, why: Denial.LimitDaily });
  });

  it('never counts more than the part of the span inside the last day', () => {
    const sessions = [{ startedAtMs: NOW - 26 * HOUR, stoppedAtMs: NOW - 23 * HOUR, durationMs: 3 * HOUR }];

    expect(gateOf(facts({ allowance: { ...FREE, dailyHoursPerUser: 1.5 }, sessions }))).toEqual({ open: true });
  });

  it('counts a session still running from its present start', () => {
    const sessions = [{ startedAtMs: NOW - 5 * HOUR, stoppedAtMs: null, durationMs: null }];

    expect(gateOf(facts({ sessions }))).toMatchObject({ open: false, why: Denial.LimitDaily });
  });

  it('says it frees when the oldest run has left the day, by the end of that run', () => {
    const sessions = [
      { startedAtMs: NOW - 20 * HOUR, stoppedAtMs: NOW - 12 * HOUR, durationMs: 7 * HOUR },
      { startedAtMs: NOW - 10 * HOUR, stoppedAtMs: NOW - 3 * HOUR, durationMs: 6 * HOUR }
    ];

    expect(gateOf(facts({ allowance: PAID, sessions }))).toEqual({ open: false, why: Denial.LimitDaily, retryAtMs: NOW - 12 * HOUR + 24 * HOUR });
  });
});

describe('personal spaces and people at once', () => {
  it('ignores live personal spaces when opening a dedicated project', () => {
    const live = [
      { createdBy: 'ada', orgId: 'org', personal: true },
      { createdBy: 'bob', orgId: 'org', personal: true }
    ];

    expect(gateOf(facts({ allowance: FREE, live }))).toEqual({ open: true });
  });

  it('allows ten people on the 100 plan and refuses the eleventh personal space', () => {
    const ten = Array.from({ length: 10 }, (_, index) => ({ createdBy: `u${index}`, orgId: 'org', personal: true }));
    const nine = ten.slice(0, 9);
    const plan100 = { ...PAID, concurrentPerUser: 4, concurrentPerOrg: 5, peopleAtOnce: 10 };

    expect(gateOf(facts({ allowance: plan100, userId: 'u9', personalOf: 'u9', live: nine }))).toEqual({ open: true });
    expect(gateOf(facts({ allowance: plan100, userId: 'u10', personalOf: 'u10', live: ten }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('defaults missing peopleAtOnce to the lowest plan', () => {
    const three = Array.from({ length: 3 }, (_, index) => ({ createdBy: `u${index}`, orgId: 'org', personal: true }));

    expect(gateOf(facts({ allowance: PAID, userId: 'u3', personalOf: 'u3', live: three }))).toMatchObject({ open: false, why: Denial.LimitConcurrent });
  });

  it('ignores own personal space and dedicated projects when checking people at once', () => {
    const live = [
      { createdBy: 'ada', orgId: 'org', personal: true },
      { createdBy: 'bob', orgId: 'org', personal: false },
      { createdBy: 'carol', orgId: 'org', personal: false },
      { createdBy: 'dave', orgId: 'other', personal: true }
    ];

    expect(gateOf(facts({ allowance: { ...PAID, peopleAtOnce: 1 }, userId: 'ada', personalOf: 'ada', live }))).toEqual({ open: true });
  });

  it('still applies eligibility, pause, credits, and daily limits to personal spaces', () => {
    expect(gateOf(facts({ allowance: { ...FREE, onCloudPlan: false, outOfCredits: true }, personalOf: 'ada' }))).toMatchObject({ why: Denial.OutOfCredits });
    expect(gateOf(facts({ allowance: { ...FREE, onCloudPlan: false }, personalOf: 'ada' }))).toMatchObject({ why: Denial.NeedsPlan });
    expect(gateOf(facts({ account: { emailConfirmed: false, createdAtMs: NOW - 48 * HOUR }, personalOf: 'ada' }))).toMatchObject({ why: Denial.EmailUnconfirmed });
    expect(gateOf(facts({ account: { emailConfirmed: true, createdAtMs: NOW - HOUR }, personalOf: 'ada' }))).toMatchObject({ why: Denial.AccountTooNew });
    expect(gateOf(facts({ paused: true, personalOf: 'ada' }))).toMatchObject({ why: Denial.Paused });
    expect(gateOf(facts({ sessions: [{ startedAtMs: NOW - 5 * HOUR, stoppedAtMs: null }], personalOf: 'ada' }))).toMatchObject({ why: Denial.LimitDaily });
  });

  it('never swaps a rival to open a personal space', () => {
    const live = [
      { createdBy: 'ada', orgId: 'org', projectId: 'p1', personal: false },
      { createdBy: 'u1', orgId: 'org', personal: true },
      { createdBy: 'u2', orgId: 'org', personal: true },
      { createdBy: 'u3', orgId: 'org', personal: true }
    ];

    expect(swapOf(facts({ allowance: PAID, userId: 'ada', personalOf: 'ada', live }), [rival({ projectId: 'p1' })])).toEqual({ takeover: Takeover.Refuse });
  });

  it('removes the rival that would be stopped, never a personal space, when checking a swap', () => {
    const live = [
      { createdBy: 'ada', orgId: 'org', projectId: 'personal-a', personal: true },
      { createdBy: 'ada', orgId: 'org', projectId: 'ded-a', personal: false },
      { createdBy: 'ada', orgId: 'org', projectId: 'hosted-q', personal: false }
    ];
    const ded = rival({ id: 'r-ded', projectId: 'ded-a' });

    expect(swapOf(facts({ allowance: PAID, userId: 'ada', live }), [ded])).toEqual({ takeover: Takeover.Stop, rival: ded });
  });

  it('checks the rival that would actually be stopped instead of the first row', () => {
    const live = [
      { createdBy: 'ada', orgId: 'org', projectId: 'p1', personal: false },
      { createdBy: 'ada', orgId: 'org', projectId: 'p2', personal: false }
    ];
    const older = rival({ id: 'r-old', projectId: 'p1', startedAtMs: NOW - 2 * HOUR });
    const missing = rival({ id: 'r-other', projectId: 'p3', startedAtMs: NOW - 3 * HOUR });

    expect(swapOf(facts({ allowance: PAID, userId: 'ada', live }), [older, missing])).toEqual({ takeover: Takeover.Refuse });
  });
});
