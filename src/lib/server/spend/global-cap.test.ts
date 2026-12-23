import { describe, expect, it } from 'vitest';
import { globalCapsOf, levelsReached, Standing, standingOf } from './global-cap';

const MICROS = 1_000_000;
const caps = { dailyMicros: 10 * MICROS, monthlyMicros: 100 * MICROS };
const spend = (day: number, month = 0, hour = 0) => ({ hourMicros: hour * MICROS, dayMicros: day * MICROS, monthMicros: month * MICROS });

describe('globalCapsOf', () => {
  it('reads both caps in dollars', () => {
    expect(globalCapsOf({ SPEND_DAILY_CAP_USD: '10', SPEND_MONTHLY_CAP_USD: '100' })).toEqual(caps);
  });

  it('is zero when a value is missing, empty, negative or not a number', () => {
    expect(globalCapsOf({})).toEqual({ dailyMicros: 0, monthlyMicros: 0 });
    expect(globalCapsOf({ SPEND_DAILY_CAP_USD: '', SPEND_MONTHLY_CAP_USD: '-3' })).toEqual({ dailyMicros: 0, monthlyMicros: 0 });
    expect(globalCapsOf({ SPEND_DAILY_CAP_USD: 'abc', SPEND_MONTHLY_CAP_USD: '5' })).toEqual({ dailyMicros: 0, monthlyMicros: 5 * MICROS });
  });
});

describe('standingOf', () => {
  it('is open below both caps', () => {
    expect(standingOf(caps, spend(9.9, 99))).toBe(Standing.Open);
  });

  it('is full at the daily cap or at the monthly cap', () => {
    expect(standingOf(caps, spend(10))).toBe(Standing.Full);
    expect(standingOf(caps, spend(1, 100))).toBe(Standing.Full);
  });

  it('is full when either cap is zero: no value, no spend', () => {
    expect(standingOf({ dailyMicros: 0, monthlyMicros: 100 * MICROS }, spend(0))).toBe(Standing.Full);
    expect(standingOf({ dailyMicros: 10 * MICROS, monthlyMicros: 0 }, spend(0))).toBe(Standing.Full);
  });
});

describe('levelsReached', () => {
  it('lists 50, 80 and 100 percent of the nearer cap', () => {
    expect(levelsReached(caps, spend(4.9))).toEqual([]);
    expect(levelsReached(caps, spend(5))).toEqual([50]);
    expect(levelsReached(caps, spend(8))).toEqual([50, 80]);
    expect(levelsReached(caps, spend(1, 100))).toEqual([50, 80, 100]);
  });

  it('lists nothing when a cap is zero', () => {
    expect(levelsReached({ dailyMicros: 0, monthlyMicros: 0 }, spend(5))).toEqual([]);
  });
});
