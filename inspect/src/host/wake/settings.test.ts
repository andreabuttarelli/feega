import { describe, expect, it } from 'vitest';
import { SignalKind } from '../signals/signal';
import { DAILY_BUDGET, DEFAULTS, Hold, Verdict, admit, change, parseSettings, statusOf, type WakeSettings } from './settings';

const NOW = Date.parse('2026-12-20T10:00:00.000Z');

const with_ = (over: Partial<WakeSettings>): WakeSettings => ({ ...DEFAULTS, ...over });

describe('the gate over settings', () => {
  it.each<[string, Partial<WakeSettings>, Verdict, Hold | null]>([
    ['defaults let it run', {}, Verdict.Run, null],
    ['off holds the request', { enabled: false }, Verdict.Hold, Hold.Off],
    ['paused holds the request', { pausedUntil: NOW + 1 }, Verdict.Hold, Hold.Paused],
    ['a pause in the past is over', { pausedUntil: NOW - 1 }, Verdict.Run, null],
    ['the budget spent today holds it', { usage: { day: '2026-12-20', runs: DAILY_BUDGET } }, Verdict.Hold, Hold.OverBudget],
    ['yesterday spend does not count', { usage: { day: '2026-12-19', runs: DAILY_BUDGET } }, Verdict.Run, null],
    ['a skipped kind is dropped for good', { skipped: [SignalKind.NewCommits] }, Verdict.Drop, null]
  ])('%s', (_, over, verdict, hold) => {
    expect(admit(with_(over), SignalKind.NewCommits, NOW)).toEqual({ verdict, hold });
  });

  it('a skipped kind does not stop the others', () => {
    expect(admit(with_({ skipped: [SignalKind.NewCommits] }), SignalKind.IdleSession, NOW).verdict).toBe(Verdict.Run);
  });
});

describe('defaults', () => {
  it('are conservative: a few runs a day and a token cap per run', () => {
    expect(DEFAULTS.dailyBudget).toBe(DAILY_BUDGET);
    expect(DEFAULTS.enabled).toBe(true);
    expect(DEFAULTS.tokenCap).toBeGreaterThan(0);
  });
});

describe('changing settings', () => {
  it('pauses for an hour, until tomorrow, and resumes', () => {
    expect(change(DEFAULTS, { pause: '1h' }, NOW).pausedUntil).toBe(NOW + 3600_000);
    expect(change(DEFAULTS, { pause: 'tomorrow' }, NOW).pausedUntil).toBe(new Date(new Date(NOW).getFullYear(), new Date(NOW).getMonth(), new Date(NOW).getDate() + 1).getTime());
    expect(change(with_({ pausedUntil: NOW + 5 }), { pause: 'resume' }, NOW).pausedUntil).toBeNull();
  });

  it('sets the budget, turns off, skips and unskips a kind', () => {
    expect(change(DEFAULTS, { budget: 7 }, NOW).dailyBudget).toBe(7);
    expect(change(DEFAULTS, { enabled: false }, NOW).enabled).toBe(false);
    const skipped = change(DEFAULTS, { skip: SignalKind.NewCommits }, NOW);
    expect(skipped.skipped).toEqual([SignalKind.NewCommits]);
    expect(change(skipped, { unskip: SignalKind.NewCommits }, NOW).skipped).toEqual([]);
  });

  it('sets the tokens per run, and ignores one that is not a positive whole number', () => {
    expect(change(DEFAULTS, { tokens: 50_000 }, NOW).tokenCap).toBe(50_000);
    expect(change(DEFAULTS, { tokens: 0 }, NOW).tokenCap).toBe(DEFAULTS.tokenCap);
  });

  it('turns auto-open on and off', () => {
    expect(DEFAULTS.autoOpen).toBe(false);
    expect(change(DEFAULTS, { autoOpen: true }, NOW).autoOpen).toBe(true);
  });

  it('ignores a budget that is not a whole number of runs', () => {
    expect(change(DEFAULTS, { budget: -2 }, NOW).dailyBudget).toBe(DEFAULTS.dailyBudget);
  });
});

describe('reading the file', () => {
  it('falls back to the defaults for junk, and keeps valid fields', () => {
    expect(parseSettings('not json')).toEqual(DEFAULTS);
    expect(parseSettings(JSON.stringify({ dailyBudget: 9, skipped: ['nope', SignalKind.NewFlows] }))).toEqual({ ...DEFAULTS, dailyBudget: 9, skipped: [SignalKind.NewFlows] });
  });
});

describe('the status', () => {
  it('says why requests are held, quietly', () => {
    expect(statusOf(with_({ held: Hold.OverBudget }), NOW)).toContain('daily budget');
    expect(statusOf(DEFAULTS, NOW)).not.toMatch(/held/i);
  });
});
