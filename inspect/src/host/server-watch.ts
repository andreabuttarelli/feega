import { listening, type Running } from './dev-server';
import { plain } from './dev-output';
import { ServerState, ToView, type ServerInfo, type ViewMessage } from '../messages';
import { RestartWatch, Signal, Step } from './restart-watch';
import type { StartProblem } from './start-problem';

const WATCH_MS = 250;

export type Watching = { started: Running; restarts: RestartWatch; current: () => boolean; act: (step: Step) => unknown };

export async function watchServer({ started, restarts, current, act }: Watching) {
  const port = Number(new URL(started.upstream).port);
  while (current()) {
    const signal = (await listening(port)) ? Signal.Alive : Signal.Lost;
    if (current()) {
      act(restarts.feed(signal, Date.now()));
    }
    await new Promise((resolve) => setTimeout(resolve, WATCH_MS));
  }
}

export const refusedReason = (refused: string, output: string): string => [refused, plain(output)].filter(Boolean).join('\n');

export type ShownContext = { info: ServerInfo | undefined; output: string; upstream: string; attached: boolean; problem?: StartProblem };

export function shownFor(step: Step, ctx: ShownContext): ViewMessage[] {
  const state = (state: ServerState, reason?: string): ViewMessage => ({ kind: ToView.Server, state, reason, problem: ctx.problem, info: ctx.info });
  const quiet = ctx.attached ? [state(ServerState.Stopped, `Nothing answers on ${ctx.upstream}`)] : [state(ServerState.Restarting)];
  const shown: Record<Step, ViewMessage[]> = {
    [Step.None]: [],
    [Step.Restarting]: quiet,
    [Step.Respawn]: [state(ServerState.Restarting)],
    [Step.Reload]: [state(ServerState.Running), { kind: ToView.Reload }],
    [Step.Backoff]: [state(ServerState.Stopped, ctx.output || 'the dev server keeps exiting')]
  };
  return shown[step];
}
