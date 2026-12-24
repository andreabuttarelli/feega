import { StepId, StepState, type Step } from '../../../packages/opening-progress/src';

const ORDER: StepId[] = [StepId.Waking, StepId.Files, StepId.Starting, StepId.Ready];
const ORDER_AFTER_SAVING: StepId[] = [StepId.Saving, ...ORDER];
const STOPPING = 'stopping';

const STEP_OF_STAGE: Record<string, StepId> = {
  creating: StepId.Waking,
  installing: StepId.Files,
  starting: StepId.Starting
};

const SERVING: ReadonlySet<string> = new Set(['running', 'warning']);

export function stepsOfStage(stage: string | null, sinceMs: number): Step[] {
  const usable = stage !== null && SERVING.has(stage);
  const order = stage === STOPPING ? ORDER_AFTER_SAVING : ORDER;
  const active = stage === STOPPING ? 0 : order.indexOf((stage && STEP_OF_STAGE[stage]) || StepId.Waking);

  return order.map((id, index) => {
    if (usable || index < active) {
      return { id, state: StepState.Done, startedAtMs: null, usualMs: null };
    }

    return { id, state: index === active ? StepState.Active : StepState.Todo, startedAtMs: index === active ? sinceMs : null, usualMs: null };
  });
}
