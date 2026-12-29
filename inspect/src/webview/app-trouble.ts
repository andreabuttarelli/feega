import type { StartProblem } from '../host/start-problem';
import { ServerState } from '../messages';

export function troubleAfter(known: StartProblem | null, { state, problem }: { state: ServerState; problem?: StartProblem }): StartProblem | null {
  if (state === ServerState.Running) {
    return null;
  }

  return problem && problem.sentence !== known?.sentence ? problem : known;
}

export const fixAsk = ({ sentence }: StartProblem): string => `My app does not start: ${sentence} Find the cause in the project and its logs, fix it, and tell me what you changed.`;
