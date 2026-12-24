import { describe, expect, it } from 'vitest';
import { analyzeTraces } from './trace-analyzer';
import { FailureKind, TraceOutcome, type TraceEntry } from './trace';

const entry = (overrides: Partial<TraceEntry> = {}): TraceEntry => ({
  id: 'tr-1',
  at: '2026-12-19T15:00:00.000Z',
  agent: 'designer',
  task: 'Fix contrast',
  outcome: TraceOutcome.Passed,
  failure: null,
  tools: [{ name: 'feega_look', ok: true, durationMs: 100 }],
  files: ['src/routes/+page.svelte'],
  durationMs: 1000,
  ...overrides
});

describe('analyzeTraces', () => {
  it('returns zeroed summary for empty input', () => {
    expect(analyzeTraces([])).toEqual({
      total: 0,
      passed: 0,
      failed: 0,
      discarded: 0,
      reverted: 0,
      passRate: 0,
      avgScoreDelta: null,
      failures: {},
      tools: []
    });
  });

  it('aggregates outcomes, failures, tool error rates, and average score delta', () => {
    const traces: TraceEntry[] = [
      entry({
        id: '1',
        outcome: TraceOutcome.Passed,
        scoreBefore: 70,
        scoreAfter: 85,
        tools: [
          { name: 'feega_look', ok: true, durationMs: 100 },
          { name: 'feega_score', ok: true, durationMs: 200 }
        ]
      }),
      entry({
        id: '2',
        outcome: TraceOutcome.Failed,
        failure: FailureKind.ToolError,
        scoreBefore: 80,
        scoreAfter: 75,
        tools: [
          { name: 'feega_look', ok: true, durationMs: 150 },
          { name: 'feega_check', ok: false, durationMs: 50, error: 'timeout' }
        ]
      }),
      entry({
        id: '3',
        outcome: TraceOutcome.Discarded,
        failure: FailureKind.VariantDiscarded,
        tools: [{ name: 'feega_check', ok: false, durationMs: 70, error: 'broken link' }]
      }),
      entry({
        id: '4',
        outcome: TraceOutcome.Reverted,
        failure: FailureKind.HumanReverted,
        tools: []
      })
    ];

    const summary = analyzeTraces(traces);

    expect(summary.total).toBe(4);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(1);
    expect(summary.discarded).toBe(1);
    expect(summary.reverted).toBe(1);
    expect(summary.passRate).toBe(0.25);
    expect(summary.avgScoreDelta).toBe(5);
    expect(summary.failures).toEqual({
      [FailureKind.ToolError]: 1,
      [FailureKind.VariantDiscarded]: 1,
      [FailureKind.HumanReverted]: 1
    });
    expect(summary.tools[0]).toEqual({
      name: 'feega_check',
      calls: 2,
      errors: 2,
      errorRate: 1,
      avgDurationMs: 60
    });
    expect(summary.tools[1]).toEqual({
      name: 'feega_look',
      calls: 2,
      errors: 0,
      errorRate: 0,
      avgDurationMs: 125
    });
    expect(summary.tools[2]).toEqual({
      name: 'feega_score',
      calls: 1,
      errors: 0,
      errorRate: 0,
      avgDurationMs: 200
    });
  });
});
