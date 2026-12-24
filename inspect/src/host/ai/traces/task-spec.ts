import { FailureKind, TraceOutcome } from './trace';

export type TaskSpec = {
  id: string;
  title: string;
  route: string;
  minScore?: number;
  requireCheckPass: boolean;
  requiredFlows: string[];
  requiredFiles: string[];
};

export type TaskResult = {
  score?: number;
  checkPassed: boolean;
  passedFlows: string[];
  changedFiles: string[];
};

export type TaskVerdict = {
  outcome: TraceOutcome;
  failure: FailureKind | null;
  reasons: string[];
};

export const evaluateTask = (spec: TaskSpec, result: TaskResult): TaskVerdict => {
  const reasons: string[] = [];
  let failure: FailureKind | null = null;

  if (spec.requireCheckPass && !result.checkPassed) {
    reasons.push('check_failed');
    failure ??= FailureKind.CheckError;
  }

  for (const flow of spec.requiredFlows) {
    if (!result.passedFlows.includes(flow)) {
      reasons.push(`missing_flow:${flow}`);
      failure ??= FailureKind.FlowStepFailed;
    }
  }

  if (spec.minScore !== undefined && (result.score === undefined || result.score < spec.minScore)) {
    const scoreText = result.score === undefined ? 'none' : String(result.score);
    reasons.push(`score_below_min:${scoreText}<${spec.minScore}`);
    failure ??= FailureKind.ScoreRegressed;
  }

  for (const file of spec.requiredFiles) {
    if (!result.changedFiles.includes(file)) {
      reasons.push(`missing_file:${file}`);
      failure ??= FailureKind.Unknown;
    }
  }

  if (reasons.length === 0) {
    return { outcome: TraceOutcome.Passed, failure: null, reasons };
  }

  return { outcome: TraceOutcome.Failed, failure, reasons };
};
