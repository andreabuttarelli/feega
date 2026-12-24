import { StepId, StepState, type Step } from '../../../../packages/opening-progress/src';

const ORDER: StepId[] = [StepId.Waking, StepId.Files, StepId.Starting, StepId.Ready];
const ORDER_AFTER_SAVING: StepId[] = [StepId.Saving, ...ORDER];
const STOPPING = 'stopping';

const STEP_OF_STATE: Record<string, StepId> = {
  creating: StepId.Waking,
  installing: StepId.Files,
  starting: StepId.Starting
};

const STEP_OF_APP: Record<string, StepId> = {
  starting: StepId.Starting
};

export type StateInput = { state: string | null; appState: string | null; usable: boolean; sinceMs: number };

export const activeStepOf = ({ state, appState }: Pick<StateInput, 'state' | 'appState'>): StepId => (state && STEP_OF_STATE[state]) || (appState && STEP_OF_APP[appState]) || StepId.Waking;

export function stepsOfState(input: StateInput): Step[] {
  const order = input.state === STOPPING ? ORDER_AFTER_SAVING : ORDER;
  const active = input.state === STOPPING ? 0 : order.indexOf(activeStepOf(input));

  return order.map((id, index) => {
    if (input.usable || index < active) {
      return { id, state: StepState.Done, startedAtMs: null, usualMs: null };
    }

    return { id, state: index === active ? StepState.Active : StepState.Todo, startedAtMs: index === active ? input.sinceMs : null, usualMs: null };
  });
}
