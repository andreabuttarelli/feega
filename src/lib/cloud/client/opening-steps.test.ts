import { describe, expect, it } from 'vitest';
import { StepId, StepState, progressOf } from '../../../../packages/opening-progress/src';
import { stepsOfPhase, stepsOfState } from './opening-steps';

const SINCE = 1000;
const idle = { appState: null, usable: false, sinceMs: SINCE };
const states = (list: ReturnType<typeof stepsOfState>) => list.map((step) => `${step.id}:${step.state}`);

describe('steps from the states the page reads', () => {
  it('walks creating, installing, starting, ready without going back', () => {
    const fractions = ['creating', 'installing', 'starting'].map((state) => progressOf({ steps: stepsOfState({ ...idle, state }), nowMs: SINCE, memory: null }).fraction);

    expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
    expect(new Set(fractions).size).toBe(3);
  });

  it('marks earlier steps done and the present one active', () => {
    expect(states(stepsOfState({ ...idle, state: 'installing' }))).toEqual([`${StepId.Waking}:${StepState.Done}`, `${StepId.Files}:${StepState.Active}`, `${StepId.Starting}:${StepState.Todo}`, `${StepId.Ready}:${StepState.Todo}`]);
  });

  it('puts saving first while the last machine is stopping, then the usual steps, none done', () => {
    const list = stepsOfState({ ...idle, state: 'stopping' });

    expect(states(list)).toEqual([`${StepId.Saving}:${StepState.Active}`, `${StepId.Waking}:${StepState.Todo}`, `${StepId.Files}:${StepState.Todo}`, `${StepId.Starting}:${StepState.Todo}`, `${StepId.Ready}:${StepState.Todo}`]);
    expect(progressOf({ steps: list, nowMs: SINCE, memory: null }).label).toBe('saving your last changes, then opening');
  });

  it('reads the app starting inside a running machine as starting', () => {
    expect(stepsOfState({ ...idle, state: 'running', appState: 'starting' }).find((step) => step.state === StepState.Active)?.id).toBe(StepId.Starting);
  });

  it('is ready only when the project is usable', () => {
    expect(stepsOfState({ ...idle, state: 'running', usable: true }).every((step) => step.state === StepState.Done)).toBe(true);
  });
});

describe('steps from the phases of a project that runs in the browser', () => {
  const active = (phase: string) => stepsOfPhase(phase, SINCE).find((step) => step.state === StepState.Active)?.id;

  it.each([
    ['', StepId.Waking],
    ['booting the VM', StepId.Waking],
    ['fetching the repository', StepId.Files],
    ['installing dependencies', StepId.Installing],
    ['restoring dependencies', StepId.Installing],
    ['starting Feega', StepId.Starting]
  ])('reads "%s" as %s', (phase, step) => {
    expect(active(phase)).toBe(step);
  });
});
