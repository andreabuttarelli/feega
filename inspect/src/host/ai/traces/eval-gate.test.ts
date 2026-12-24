import { describe, expect, it } from 'vitest';
import { decidePromotion, PromotionDecision, type EvalRun } from './eval-gate';
import { FailureKind, TraceOutcome } from './trace';

const run = (taskId: string, outcome: TraceOutcome, score?: number): EvalRun => ({
  taskId,
  verdict: { outcome, failure: outcome === TraceOutcome.Passed ? null : FailureKind.CheckError, reasons: [] },
  score
});

describe('decidePromotion', () => {
  it('promotes when candidate passes all tasks and improves a failing baseline', () => {
    const baseline = [run('t1', TraceOutcome.Failed, 60), run('t2', TraceOutcome.Passed, 80)];
    const candidate = [run('t1', TraceOutcome.Passed, 85), run('t2', TraceOutcome.Passed, 80)];

    const result = decidePromotion(baseline, candidate);

    expect(result.decision).toBe(PromotionDecision.Promote);
    expect(result.regressions).toEqual([]);
    expect(result.improvements).toEqual(['t1']);
  });

  it('promotes when candidate improves score without regressions', () => {
    const baseline = [run('t1', TraceOutcome.Passed, 80)];
    const candidate = [run('t1', TraceOutcome.Passed, 90)];

    const result = decidePromotion(baseline, candidate);

    expect(result.decision).toBe(PromotionDecision.Promote);
    expect(result.improvements).toEqual(['t1']);
  });

  it('rejects when candidate introduces a regression on a passing task', () => {
    const baseline = [run('t1', TraceOutcome.Passed, 85), run('t2', TraceOutcome.Failed, 60)];
    const candidate = [run('t1', TraceOutcome.Failed, 50), run('t2', TraceOutcome.Passed, 85)];

    const result = decidePromotion(baseline, candidate);

    expect(result.decision).toBe(PromotionDecision.Reject);
    expect(result.regressions).toEqual(['t1']);
  });

  it('rejects when candidate lowers score on a task', () => {
    const baseline = [run('t1', TraceOutcome.Passed, 90)];
    const candidate = [run('t1', TraceOutcome.Passed, 82)];

    const result = decidePromotion(baseline, candidate);

    expect(result.decision).toBe(PromotionDecision.Reject);
    expect(result.regressions).toEqual(['t1']);
  });

  it('rejects when there are no improvements and no regressions', () => {
    const baseline = [run('t1', TraceOutcome.Passed, 80)];
    const candidate = [run('t1', TraceOutcome.Passed, 80)];

    const result = decidePromotion(baseline, candidate);

    expect(result.decision).toBe(PromotionDecision.Reject);
    expect(result.improvements).toEqual([]);
    expect(result.regressions).toEqual([]);
  });

  it('rejects when candidate runs are empty', () => {
    expect(decidePromotion([], []).decision).toBe(PromotionDecision.Reject);
  });
});
