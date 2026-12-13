import { describe, expect, it } from 'vitest';
import { CostStatus, InfluencerStage, Platform } from './influencers';
import { influencer } from './fixtures';
import { DEFAULT_BUDGET_EUR, Pin, parseSimulation, simulate } from './influencer-simulate';

const priced = (id: string, costEur: number, reach: number, extra: object = {}) =>
  influencer({ id, name: id, platform: Platform.Newsletter, costEur, costStatus: CostStatus.Public, reach, ...extra });
const options = (changes: object = {}) => ({ budget: DEFAULT_BUDGET_EUR, includeEstimated: false, pins: {}, ...changes });
const ids = (result: ReturnType<typeof simulate>) => result.chosen.map((row) => row.id).sort();

describe('simulate', () => {
  it('picks the set with the most expected signups inside the budget', () => {
    const rows = [priced('big', 100, 10_000), priced('a', 60, 7000), priced('b', 60, 7000)];

    const result = simulate(rows, options({ budget: 120 }));

    expect(ids(result)).toEqual(['a', 'b']);
    expect(result.totals.cost).toBe(120);
    expect(result.left).toBe(0);
  });

  it('never goes over the budget', () => {
    const rows = [priced('a', 80, 9000), priced('b', 80, 8000), priced('c', 40, 3000)];

    for (const budget of [0, 39, 40, 119, 120, 150, 200]) {
      const result = simulate(rows, options({ budget }));

      expect(result.totals.cost).toBeLessThanOrEqual(budget);
      expect(result.left).toBe(budget - result.totals.cost);
    }
  });

  it('counts only a known cost, and an estimated one only when asked', () => {
    const rows = [priced('known', 50, 5000), priced('guess', 50, 9000, { costStatus: CostStatus.Estimated }), influencer({ id: 'unknown', costEur: null, reach: 9000 }), priced('asked', 10, 9000, { costStatus: CostStatus.Asked })];

    expect(ids(simulate(rows, options({ budget: 1000 })))).toEqual(['known']);
    expect(ids(simulate(rows, options({ budget: 1000, includeEstimated: true })))).toEqual(['guess', 'known']);
  });

  it('leaves out declined creators and those with no reach estimate to count on', () => {
    const rows = [priced('gone', 10, 9000, { stage: InfluencerStage.Declined }), priced('ok', 10, 9000)];

    expect(ids(simulate(rows, options()))).toEqual(['ok']);
  });

  it('keeps a pinned in creator and spends the rest of the budget around it', () => {
    const rows = [priced('weak', 100, 1000), priced('strong', 100, 9000), priced('small', 40, 2000)];

    const result = simulate(rows, options({ budget: 150, pins: { weak: Pin.In } }));

    expect(ids(result)).toEqual(['small', 'weak']);
    expect(result.chosen.find((row) => row.id === 'weak')?.pinned).toBe(Pin.In);
  });

  it('keeps a pinned out creator out', () => {
    const rows = [priced('strong', 100, 9000), priced('small', 40, 2000)];

    expect(ids(simulate(rows, options({ budget: 150, pins: { strong: Pin.Out } })))).toEqual(['small']);
  });

  it('reports a pin that goes over the budget as negative money left', () => {
    const result = simulate([priced('dear', 200, 9000)], options({ budget: 150, pins: { dear: Pin.In } }));

    expect(result.left).toBe(-50);
  });

  it('prefers the cheaper set when two give the same signups, and the same answer every time', () => {
    const rows = [priced('b', 50, 5000), priced('a', 30, 5000)];

    const first = simulate(rows, options({ budget: 60 }));

    expect(ids(first)).toEqual(['a']);
    expect(ids(simulate([...rows].reverse(), options({ budget: 60 })))).toEqual(['a']);
  });

  it('totals the cost, reach, clicks and signups with a low and high range', () => {
    const result = simulate([priced('a', 50, 10_000), priced('b', 30, 5000)], options());

    expect(result.totals.cost).toBe(80);
    expect(result.totals.reach).toBe(15_000);
    expect(result.totals.clicks).toBeCloseTo(450);
    expect(result.totals.signups.mid).toBeCloseTo(22.5);
    expect(result.totals.signups.low).toBeLessThan(result.totals.signups.mid);
    expect(result.totals.signups.high).toBeGreaterThan(result.totals.signups.mid);
  });

  it('lists every candidate with its pin so it can be pinned', () => {
    const result = simulate([priced('a', 50, 10_000), priced('z', 50, 10_000, { stage: InfluencerStage.Declined })], options({ pins: { a: Pin.Out } }));

    expect(result.candidates.map((row) => [row.id, row.pinned])).toEqual([['a', Pin.Out]]);
  });
});

describe('parseSimulation', () => {
  it('reads the budget, the estimated toggle and the pins from the url', () => {
    const parsed = parseSimulation(new URLSearchParams('budget=300&estimated=on&in=a&in=b&out=c'));

    expect(parsed).toEqual({ budget: 300, includeEstimated: true, pins: { a: Pin.In, b: Pin.In, c: Pin.Out } });
  });

  it('falls back to 150 euro for a missing or bad budget, and out wins over in', () => {
    expect(parseSimulation(new URLSearchParams('')).budget).toBe(150);
    expect(parseSimulation(new URLSearchParams('budget=-4')).budget).toBe(150);
    expect(parseSimulation(new URLSearchParams('budget=abc')).budget).toBe(150);
    expect(parseSimulation(new URLSearchParams('in=a&out=a')).pins).toEqual({ a: Pin.Out });
  });
});
