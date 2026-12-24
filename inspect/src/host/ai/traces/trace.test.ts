import { mkdtemp, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { classifyFailure, FailureKind, formatTraceLine, parseTraceLine, TraceOutcome, type TraceEntry } from './trace';
import { appendTrace, defaultTraceDir, readTraces } from './trace-store';

const sample = (overrides: Partial<TraceEntry> = {}): TraceEntry => ({
  id: 'tr-1',
  at: '2026-12-19T15:00:00.000Z',
  agent: 'designer',
  task: 'Fix contrast on hero',
  outcome: TraceOutcome.Passed,
  failure: null,
  tools: [{ name: 'feega_look', ok: true, durationMs: 120 }],
  files: ['src/routes/+page.svelte'],
  scoreBefore: 72,
  scoreAfter: 88,
  durationMs: 4200,
  ...overrides
});

describe('classifyFailure', () => {
  it('returns null when outcome passed', () => {
    expect(classifyFailure(sample())).toBeNull();
  });

  it('classifies discarded outcome', () => {
    expect(classifyFailure(sample({ outcome: TraceOutcome.Discarded }))).toBe(FailureKind.VariantDiscarded);
  });

  it('classifies reverted outcome', () => {
    expect(classifyFailure(sample({ outcome: TraceOutcome.Reverted }))).toBe(FailureKind.HumanReverted);
  });

  it('classifies score regression', () => {
    const entry = sample({ outcome: TraceOutcome.Failed, scoreBefore: 85, scoreAfter: 70 });

    expect(classifyFailure(entry)).toBe(FailureKind.ScoreRegressed);
  });

  it('classifies tool error', () => {
    const entry = sample({
      outcome: TraceOutcome.Failed,
      tools: [{ name: 'feega_check', ok: false, durationMs: 80, error: 'boom' }]
    });

    expect(classifyFailure(entry)).toBe(FailureKind.ToolError);
  });

  it('classifies check error from failed reason', () => {
    const entry = sample({ outcome: TraceOutcome.Failed, error: 'check_error: 2 broken links' });

    expect(classifyFailure(entry)).toBe(FailureKind.CheckError);
  });

  it('classifies flow step failure from failed reason', () => {
    const entry = sample({ outcome: TraceOutcome.Failed, error: 'flow_step_failed: Sign up' });

    expect(classifyFailure(entry)).toBe(FailureKind.FlowStepFailed);
  });

  it('falls back to unknown for unclassified failure', () => {
    expect(classifyFailure(sample({ outcome: TraceOutcome.Failed, error: 'unexpected' }))).toBe(FailureKind.Unknown);
  });
});

describe('trace JSONL serialization', () => {
  it('round-trips a trace entry through JSONL', () => {
    const entry = sample({ outcome: TraceOutcome.Failed, failure: FailureKind.ToolError, error: 'timeout' });
    const line = formatTraceLine(entry);

    expect(line.includes('\n')).toBe(false);
    expect(parseTraceLine(line)).toEqual(entry);
  });

  it('returns null for malformed JSONL line', () => {
    expect(parseTraceLine('{bad json')).toBeNull();
    expect(parseTraceLine('   ')).toBeNull();
  });
});

describe('trace-store', () => {
  const dirs: string[] = [];

  afterEach(async () => {
    await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('uses global ~/.feega/traces as the default directory', () => {
    expect(defaultTraceDir()).toBe(join(homedir(), '.feega', 'traces'));
  });

  it('returns empty list when no trace file exists', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'feega-trace-'));
    dirs.push(dir);

    expect(await readTraces(dir)).toEqual([]);
  });

  it('appends and reads trace entries in order', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'feega-trace-'));
    dirs.push(dir);

    const first = sample({ id: 'tr-1' });
    const second = sample({ id: 'tr-2', outcome: TraceOutcome.Failed, tools: [{ name: 'feega_score', ok: false, durationMs: 50, error: 'no chrome' }] });

    await appendTrace(first, dir);
    await appendTrace(second, dir);

    const loaded = await readTraces(dir);

    expect(loaded).toHaveLength(2);
    expect(loaded[0].id).toBe('tr-1');
    expect(loaded[1].id).toBe('tr-2');
    expect(loaded[1].failure).toBe(FailureKind.ToolError);
  });

  it('respects optional limit returning the newest entries', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'feega-trace-'));
    dirs.push(dir);

    await appendTrace(sample({ id: 'tr-1' }), dir);
    await appendTrace(sample({ id: 'tr-2' }), dir);
    await appendTrace(sample({ id: 'tr-3' }), dir);

    const loaded = await readTraces(dir, 2);

    expect(loaded.map((entry) => entry.id)).toEqual(['tr-2', 'tr-3']);
  });
});
