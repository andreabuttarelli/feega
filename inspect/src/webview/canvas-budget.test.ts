import { describe, expect, it } from 'vitest';
import { BUDGET, Verdict, nextBudget, verdictOf, type Sample } from './canvas-budget';

const calm: Sample = { fps: 60, longTasks: 0, heapRatio: 0.2 };

describe('verdictOf', () => {
  it('grows when frames are fast, no long task and the heap is low', () => {
    expect(verdictOf(calm)).toBe(Verdict.Grow);
  });

  it('grows when the heap is unknown', () => {
    expect(verdictOf({ ...calm, heapRatio: null })).toBe(Verdict.Grow);
  });

  it('holds when frames are a little slow', () => {
    expect(verdictOf({ ...calm, fps: 40 })).toBe(Verdict.Hold);
  });

  it('holds on a single long task', () => {
    expect(verdictOf({ ...calm, longTasks: 1 })).toBe(Verdict.Hold);
  });

  it('shrinks when frames drop, long tasks pile up or the heap is nearly full', () => {
    expect(verdictOf({ ...calm, fps: 20 })).toBe(Verdict.Shrink);
    expect(verdictOf({ ...calm, longTasks: 4 })).toBe(Verdict.Shrink);
    expect(verdictOf({ ...calm, heapRatio: 0.9 })).toBe(Verdict.Shrink);
  });
});

describe('nextBudget', () => {
  it('starts with a wave and adds one wave at a time', () => {
    expect(nextBudget(BUDGET.wave, calm)).toBe(BUDGET.wave * 2);
  });

  it('never goes past the ceiling', () => {
    expect(nextBudget(BUDGET.ceiling, calm)).toBe(BUDGET.ceiling);
    expect(nextBudget(BUDGET.ceiling - 1, calm)).toBe(BUDGET.ceiling);
  });

  it('drops a wave when struggling, never below the first wave', () => {
    expect(nextBudget(12, { ...calm, fps: 10 })).toBe(8);
    expect(nextBudget(BUDGET.wave, { ...calm, fps: 10 })).toBe(BUDGET.wave);
  });

  it('keeps the budget when holding', () => {
    expect(nextBudget(8, { ...calm, longTasks: 1 })).toBe(8);
  });
});
