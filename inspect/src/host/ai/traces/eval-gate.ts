import type { TaskVerdict } from './task-spec';
import { TraceOutcome } from './trace';

export enum PromotionDecision {
  Promote = 'promote',
  Reject = 'reject'
}

export type EvalRun = {
  taskId: string;
  verdict: TaskVerdict;
  score?: number;
};

export type PromotionResult = {
  decision: PromotionDecision;
  improvements: string[];
  regressions: string[];
};

const passed = (run: EvalRun): boolean => run.verdict.outcome === TraceOutcome.Passed;

const regressed = (base: EvalRun, next: EvalRun): boolean => {
  if (passed(base) && !passed(next)) {
    return true;
  }

  if (base.score !== undefined && next.score !== undefined && next.score < base.score) {
    return true;
  }

  return false;
};

const improved = (base: EvalRun | undefined, next: EvalRun): boolean => {
  if (!base) {
    return passed(next);
  }

  if (!passed(base) && passed(next)) {
    return true;
  }

  if (base.score !== undefined && next.score !== undefined && next.score > base.score) {
    return true;
  }

  return false;
};

export const decidePromotion = (baseline: EvalRun[], candidate: EvalRun[]): PromotionResult => {
  if (candidate.length === 0) {
    return { decision: PromotionDecision.Reject, improvements: [], regressions: [] };
  }

  const baseById = new Map(baseline.map((run) => [run.taskId, run]));
  const improvements: string[] = [];
  const regressions: string[] = [];

  for (const next of candidate) {
    const base = baseById.get(next.taskId);

    if (base && regressed(base, next)) {
      regressions.push(next.taskId);
      continue;
    }

    if (improved(base, next)) {
      improvements.push(next.taskId);
    }
  }

  const decision = regressions.length === 0 && improvements.length > 0 ? PromotionDecision.Promote : PromotionDecision.Reject;

  return { decision, improvements, regressions };
};
