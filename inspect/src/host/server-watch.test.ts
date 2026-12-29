import { describe, expect, it } from 'vitest';
import { ServerState, ToView } from '../messages';
import { RestartWatch, Signal, Step } from './restart-watch';
import { shownFor } from './server-watch';

const context = { info: undefined, output: '', upstream: 'http://127.0.0.1:5173', attached: false };

describe('shownFor', () => {
  it('sends the problem it is given while the app is down', () => {
    const shown = shownFor(Step.Backoff, { ...context, problem: { sentence: 'it broke.' } });

    expect(shown.find((message) => message.kind === ToView.Server)).toMatchObject({ state: ServerState.Stopped, problem: { sentence: 'it broke.' } });
  });

  it('only says the app is coming back while it restarts', () => {
    expect(shownFor(Step.Respawn, context)).toEqual([expect.objectContaining({ kind: ToView.Server, state: ServerState.Restarting })]);
  });
});

describe('an app that keeps exiting', () => {
  it('stays on the growing waits while the exits keep coming', () => {
    const watch = new RestartWatch();
    const exits = [0, 1, 2, 3, 40_000, 80_000, 120_000].map((at) => watch.feed(Signal.Exited, at));

    expect(exits.slice(3)).toEqual([Step.Backoff, Step.Backoff, Step.Backoff, Step.Backoff]);
  });
});
