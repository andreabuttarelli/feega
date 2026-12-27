import { listening, type Running } from './dev-server';
import { plain } from './dev-output';
import { ServerState, ToView, type ServerInfo, type ViewMessage } from '../messages';
import { RestartWatch, Signal, Step } from './restart-watch';
import { StopNext, exitText, stopNotice, type Exit } from './server-stop';
import { problemOf } from './start-problem';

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

export type ShownContext = { info: ServerInfo | undefined; output: string; exit: Exit | null; upstream: string; attached: boolean };

const UNKNOWN_EXIT = 'The dev server stopped';

export function shownFor(step: Step, ctx: ShownContext): ViewMessage[] {
  const state = (state: ServerState, reason?: string): ViewMessage => ({ kind: ToView.Server, state, reason, ...(state === ServerState.Stopped ? { problem: problemOf(`${reason ?? ''}\n${ctx.output}`) } : {}), info: ctx.info });
  const stop = (next: StopNext, why: string): ViewMessage => ({ kind: ToView.DevStopped, stop: stopNotice(next, why, ctx.output) });
  const why = ctx.exit ? exitText(ctx.exit) : UNKNOWN_EXIT;
  const unreachable = `Nothing answers on ${ctx.upstream}`;
  const quiet = ctx.attached ? [state(ServerState.Stopped, unreachable), stop(StopNext.Attached, unreachable)] : [state(ServerState.Restarting)];
  const shown: Record<Step, ViewMessage[]> = {
    [Step.None]: [],
    [Step.Restarting]: quiet,
    [Step.Respawn]: [state(ServerState.Restarting), stop(StopNext.Restarting, why)],
    [Step.Reload]: [state(ServerState.Running), { kind: ToView.DevStopped, stop: null }, { kind: ToView.Reload }],
    [Step.GiveUp]: [state(ServerState.Stopped, ctx.output || 'the dev server keeps exiting'), stop(StopNext.GaveUp, why)]
  };
  return shown[step];
}
