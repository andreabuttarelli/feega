export enum TraceOutcome {
  Passed = 'passed',
  Failed = 'failed',
  Discarded = 'discarded',
  Reverted = 'reverted'
}

export enum FailureKind {
  CheckError = 'check_error',
  FlowStepFailed = 'flow_step_failed',
  ScoreRegressed = 'score_regressed',
  ToolError = 'tool_error',
  VariantDiscarded = 'variant_discarded',
  HumanReverted = 'human_reverted',
  Unknown = 'unknown'
}

export type TraceToolCall = {
  name: string;
  ok: boolean;
  durationMs: number;
  error?: string;
};

export type TraceEntry = {
  id: string;
  at: string;
  agent: string;
  task: string;
  outcome: TraceOutcome;
  failure: FailureKind | null;
  tools: TraceToolCall[];
  files: string[];
  scoreBefore?: number;
  scoreAfter?: number;
  durationMs: number;
  error?: string;
};

const OUTCOME_FAILURES: Partial<Record<TraceOutcome, FailureKind>> = {
  [TraceOutcome.Discarded]: FailureKind.VariantDiscarded,
  [TraceOutcome.Reverted]: FailureKind.HumanReverted
};

const ERROR_PREFIXES: Array<[string, FailureKind]> = [
  [FailureKind.CheckError, FailureKind.CheckError],
  [FailureKind.FlowStepFailed, FailureKind.FlowStepFailed]
];

export const classifyFailure = (entry: TraceEntry): FailureKind | null => {
  if (entry.outcome === TraceOutcome.Passed) {
    return null;
  }

  const mapped = OUTCOME_FAILURES[entry.outcome];
  if (mapped) {
    return mapped;
  }

  if (entry.scoreBefore !== undefined && entry.scoreAfter !== undefined && entry.scoreAfter < entry.scoreBefore) {
    return FailureKind.ScoreRegressed;
  }

  if (entry.tools.some((tool) => !tool.ok)) {
    return FailureKind.ToolError;
  }

  const message = entry.error ?? '';
  const matched = ERROR_PREFIXES.find(([prefix]) => message.startsWith(prefix));
  if (matched) {
    return matched[1];
  }

  return FailureKind.Unknown;
};

export const formatTraceLine = (entry: TraceEntry): string => JSON.stringify(entry);

export const parseTraceLine = (line: string): TraceEntry | null => {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  try {
    return JSON.parse(trimmed) as TraceEntry;
  } catch {
    return null;
  }
};
