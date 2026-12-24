import { TraceOutcome, type FailureKind, type TraceEntry } from './trace';

export type ToolStats = {
  name: string;
  calls: number;
  errors: number;
  errorRate: number;
  avgDurationMs: number;
};

export type TraceSummary = {
  total: number;
  passed: number;
  failed: number;
  discarded: number;
  reverted: number;
  passRate: number;
  avgScoreDelta: number | null;
  failures: Partial<Record<FailureKind, number>>;
  tools: ToolStats[];
};

type ToolAcc = { calls: number; errors: number; totalDurationMs: number };

const toStats = ([name, acc]: [string, ToolAcc]): ToolStats => ({
  name,
  calls: acc.calls,
  errors: acc.errors,
  errorRate: acc.errors / acc.calls,
  avgDurationMs: acc.totalDurationMs / acc.calls
});

const sortTools = (a: ToolStats, b: ToolStats): number => {
  if (b.errorRate !== a.errorRate) {
    return b.errorRate - a.errorRate;
  }

  return b.calls - a.calls;
};

export const analyzeTraces = (entries: TraceEntry[]): TraceSummary => {
  if (entries.length === 0) {
    return {
      total: 0,
      passed: 0,
      failed: 0,
      discarded: 0,
      reverted: 0,
      passRate: 0,
      avgScoreDelta: null,
      failures: {},
      tools: []
    };
  }

  let passed = 0;
  let failed = 0;
  let discarded = 0;
  let reverted = 0;
  let deltaSum = 0;
  let deltaCount = 0;
  const failures: Partial<Record<FailureKind, number>> = {};
  const toolAccs = new Map<string, ToolAcc>();

  for (const entry of entries) {
    if (entry.outcome === TraceOutcome.Passed) {
      passed += 1;
    } else if (entry.outcome === TraceOutcome.Failed) {
      failed += 1;
    } else if (entry.outcome === TraceOutcome.Discarded) {
      discarded += 1;
    } else if (entry.outcome === TraceOutcome.Reverted) {
      reverted += 1;
    }

    if (entry.failure !== null) {
      failures[entry.failure] = (failures[entry.failure] ?? 0) + 1;
    }

    if (entry.scoreBefore !== undefined && entry.scoreAfter !== undefined) {
      deltaSum += entry.scoreAfter - entry.scoreBefore;
      deltaCount += 1;
    }

    for (const tool of entry.tools) {
      const current = toolAccs.get(tool.name) ?? { calls: 0, errors: 0, totalDurationMs: 0 };
      toolAccs.set(tool.name, {
        calls: current.calls + 1,
        errors: current.errors + (tool.ok ? 0 : 1),
        totalDurationMs: current.totalDurationMs + tool.durationMs
      });
    }
  }

  const tools = [...toolAccs.entries()].map(toStats).sort(sortTools);

  return {
    total: entries.length,
    passed,
    failed,
    discarded,
    reverted,
    passRate: passed / entries.length,
    avgScoreDelta: deltaCount === 0 ? null : deltaSum / deltaCount,
    failures,
    tools
  };
};
