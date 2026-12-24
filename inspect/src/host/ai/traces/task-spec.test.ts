import { describe, expect, it } from 'vitest';
import { evaluateTask, type TaskResult, type TaskSpec } from './task-spec';
import { FailureKind, TraceOutcome } from './trace';

const spec = (overrides: Partial<TaskSpec> = {}): TaskSpec => ({
  id: 'hero-contrast',
  title: 'Improve hero contrast',
  route: '/',
  minScore: 80,
  requireCheckPass: true,
  requiredFlows: ['sign-up'],
  requiredFiles: ['src/routes/+page.svelte'],
  ...overrides
});

const result = (overrides: Partial<TaskResult> = {}): TaskResult => ({
  score: 86,
  checkPassed: true,
  passedFlows: ['sign-up'],
  changedFiles: ['src/routes/+page.svelte'],
  ...overrides
});

describe('evaluateTask', () => {
  it('passes when all requirements are satisfied', () => {
    const verdict = evaluateTask(spec(), result());

    expect(verdict.outcome).toBe(TraceOutcome.Passed);
    expect(verdict.failure).toBeNull();
    expect(verdict.reasons).toEqual([]);
  });

  it('fails with CheckError when feega_check fails', () => {
    const verdict = evaluateTask(spec(), result({ checkPassed: false }));

    expect(verdict.outcome).toBe(TraceOutcome.Failed);
    expect(verdict.failure).toBe(FailureKind.CheckError);
    expect(verdict.reasons).toContain('check_failed');
  });

  it('fails with FlowStepFailed when a required flow did not pass', () => {
    const verdict = evaluateTask(spec(), result({ passedFlows: [] }));

    expect(verdict.outcome).toBe(TraceOutcome.Failed);
    expect(verdict.failure).toBe(FailureKind.FlowStepFailed);
    expect(verdict.reasons).toContain('missing_flow:sign-up');
  });

  it('fails with ScoreRegressed when score is below minScore', () => {
    const verdict = evaluateTask(spec(), result({ score: 74 }));

    expect(verdict.outcome).toBe(TraceOutcome.Failed);
    expect(verdict.failure).toBe(FailureKind.ScoreRegressed);
    expect(verdict.reasons).toContain('score_below_min:74<80');
  });

  it('fails with Unknown when a required file was not changed', () => {
    const verdict = evaluateTask(spec(), result({ changedFiles: [] }));

    expect(verdict.outcome).toBe(TraceOutcome.Failed);
    expect(verdict.failure).toBe(FailureKind.Unknown);
    expect(verdict.reasons).toContain('missing_file:src/routes/+page.svelte');
  });

  it('skips optional checks when not required by the spec', () => {
    const minimal = spec({ minScore: undefined, requireCheckPass: false, requiredFlows: [], requiredFiles: [] });
    const verdict = evaluateTask(minimal, result({ score: undefined, checkPassed: false, passedFlows: [], changedFiles: [] }));

    expect(verdict.outcome).toBe(TraceOutcome.Passed);
    expect(verdict.failure).toBeNull();
  });
});
