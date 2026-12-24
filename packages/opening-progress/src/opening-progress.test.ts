import { describe, expect, it } from 'vitest';
import { DEFAULT_MS, SLOW_NOTE, StepId, StepState, progressOf, restoreMemory, saveMemory, type Memory, type Step } from './opening-progress';

const SECOND = 1000;
const T0 = 1_000_000;
const ORDER = [StepId.Waking, StepId.Files, StepId.Starting, StepId.Ready];

const step = (id: StepId, state: StepState, startedAtMs: number | null = null, usualMs: number | null = null): Step => ({ id, state, startedAtMs, usualMs });

const at = (active: StepId, usual: number | null = null): Step[] => {
  const index = ORDER.indexOf(active);

  return ORDER.map((id, i) => step(id, i < index ? StepState.Done : i === index ? StepState.Active : StepState.Todo, i === index ? T0 : null, usual));
};

const run = (steps: Step[], nowMs: number, memory: Memory | null = null) => progressOf({ steps, nowMs, memory });

describe('opening progress', () => {
  it('names saving the last changes while that step is active', () => {
    const steps = [step(StepId.Saving, StepState.Active, T0), step(StepId.Waking, StepState.Todo), step(StepId.Files, StepState.Todo), step(StepId.Starting, StepState.Todo), step(StepId.Ready, StepState.Todo)];

    expect(run(steps, T0 + SECOND).label).toBe('saving your last changes, then opening');
  });

  it('moves forward as real steps finish', () => {
    const waking = run(at(StepId.Waking), T0 + SECOND).fraction;
    const files = run(at(StepId.Files), T0 + SECOND).fraction;
    const starting = run(at(StepId.Starting), T0 + SECOND).fraction;

    expect(files).toBeGreaterThan(waking);
    expect(starting).toBeGreaterThan(files);
  });

  it('never goes back when a step appears midway', () => {
    const before = run(at(StepId.Starting), T0 + 3 * SECOND);
    const withInstall = [step(StepId.Waking, StepState.Done), step(StepId.Files, StepState.Done), step(StepId.Installing, StepState.Active, T0), step(StepId.Starting, StepState.Todo), step(StepId.Ready, StepState.Todo)];

    expect(run(withInstall, T0 + 3 * SECOND, before.memory).fraction).toBeGreaterThanOrEqual(before.fraction);
  });

  it('eases towards the end of the present step without passing it', () => {
    const early = run(at(StepId.Files), T0).fraction;
    const late = run(at(StepId.Files), T0 + 600 * SECOND).fraction;
    const next = run(at(StepId.Starting), T0).fraction;

    expect(late).toBeGreaterThan(early);
    expect(late).toBeLessThan(next);
  });

  it('never reaches 100% before the project is usable', () => {
    const finishing = [step(StepId.Waking, StepState.Done), step(StepId.Files, StepState.Done), step(StepId.Starting, StepState.Done), step(StepId.Ready, StepState.Active, T0)];
    const usable = finishing.map((s) => ({ ...s, state: StepState.Done }));
    const waiting = run(finishing, T0 + 900 * SECOND);

    expect(waiting.fraction).toBeLessThan(1);
    expect(run(usable, T0 + 901 * SECOND, waiting.memory).fraction).toBe(1);
  });

  it('never stands still for more than 2 seconds', () => {
    const steps = at(StepId.Starting);
    let memory: Memory | null = null;
    let last = -1;
    let movedAt = T0;

    for (let ms = 0; ms <= 120 * SECOND; ms += 250) {
      const progress = run(steps, T0 + ms, memory);
      memory = progress.memory;
      if (progress.fraction > last) {
        last = progress.fraction;
        movedAt = T0 + ms;
      }
      expect(T0 + ms - movedAt).toBeLessThanOrEqual(2 * SECOND);
    }
  });

  it('continues where it was after a reload', () => {
    const before = run(at(StepId.Starting), T0 + 8 * SECOND);
    const restored = restoreMemory(saveMemory(before.memory), T0 + 9 * SECOND);

    expect(run(at(StepId.Waking), T0 + 9 * SECOND, restored).fraction).toBeGreaterThanOrEqual(before.fraction);
  });

  it('forgets a memory from an old visit', () => {
    const before = run(at(StepId.Starting), T0);

    expect(restoreMemory(saveMemory(before.memory), T0 + 3600 * SECOND)).toBeNull();
    expect(restoreMemory('garbage', T0)).toBeNull();
  });

  it('hides the percentage on a first open and shows it once usual times are known', () => {
    expect(run(at(StepId.Files), T0 + SECOND).percent).toBeNull();
    expect(run(at(StepId.Files, 5 * SECOND), T0 + SECOND).percent).not.toBeNull();
  });

  it('adds one honest line when a step takes longer than usual', () => {
    const usual = 5 * SECOND;

    expect(run(at(StepId.Files, usual), T0 + 2 * SECOND).note).toBeNull();
    expect(run(at(StepId.Files, usual), T0 + 60 * SECOND).note).toBe(SLOW_NOTE);
    expect(DEFAULT_MS[StepId.Files]).toBeGreaterThan(0);
  });
});
