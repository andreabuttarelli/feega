import { describe, expect, it } from 'vitest';
import { StepId, StepState } from '../../../packages/opening-progress/src';
import { stepsOfStage } from './steps';

describe('steps of a server stage', () => {
  it('marks the steps before the current stage as done', () => {
    const steps = stepsOfStage('installing', 1000);

    expect(steps.map((step) => [step.id, step.state])).toEqual([
      [StepId.Waking, StepState.Done],
      [StepId.Files, StepState.Active],
      [StepId.Starting, StepState.Todo],
      [StepId.Ready, StepState.Todo]
    ]);
    expect(steps[1].startedAtMs).toBe(1000);
  });

  it('puts saving the last changes first while the last machine stops', () => {
    expect(stepsOfStage('stopping', 0).map((step) => [step.id, step.state])).toEqual([
      [StepId.Saving, StepState.Active],
      [StepId.Waking, StepState.Todo],
      [StepId.Files, StepState.Todo],
      [StepId.Starting, StepState.Todo],
      [StepId.Ready, StepState.Todo]
    ]);
  });

  it('is all done once the machine runs', () => {
    expect(stepsOfStage('running', 0).every((step) => step.state === StepState.Done)).toBe(true);
  });

  it('starts at waking when the stage is unknown', () => {
    expect(stepsOfStage(null, 0)[0].state).toBe(StepState.Active);
  });
});
