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

function stepsUpTo(order: StepId[], active: number, sinceMs: number): Step[] {
  return order.map((id, index) => {
    if (index < active) {
      return { id, state: StepState.Done, startedAtMs: null, usualMs: null };
    }

    return { id, state: index === active ? StepState.Active : StepState.Todo, startedAtMs: index === active ? sinceMs : null, usualMs: null };
  });
}

export function stepsOfState(input: StateInput): Step[] {
  const order = input.state === STOPPING ? ORDER_AFTER_SAVING : ORDER;
  const active = input.state === STOPPING ? 0 : order.indexOf(activeStepOf(input));

  return stepsUpTo(order, input.usable ? order.length : active, input.sinceMs);
}

const ORDER_IN_BROWSER: StepId[] = [StepId.Waking, StepId.Files, StepId.Installing, StepId.Starting, StepId.Ready];

const STEP_OF_PHASE: Record<string, StepId> = {
  'fetching the repository': StepId.Files,
  'installing dependencies': StepId.Installing,
  'restoring dependencies': StepId.Installing,
  'starting Feega': StepId.Starting
};

export const stepsOfPhase = (phase: string, sinceMs: number): Step[] => stepsUpTo(ORDER_IN_BROWSER, ORDER_IN_BROWSER.indexOf(STEP_OF_PHASE[phase] ?? StepId.Waking), sinceMs);
