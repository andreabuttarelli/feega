import { describe, expect, it } from 'vitest';
import { ServerState, ToView } from '../messages';
import { Step } from './restart-watch';
import { shownFor } from './server-watch';
import { ProblemAction } from './start-problem';

const context = (output: string) => ({ info: undefined, output, exit: null, upstream: 'http://127.0.0.1:5173', attached: false });

describe('shownFor', () => {
  it('sends the problem in one sentence when the server gives up', () => {
    const shown = shownFor(Step.GiveUp, context('Error: listen EADDRINUSE: address already in use 127.0.0.1:5173'));
    const stopped = shown.find((message) => message.kind === ToView.Server && message.state === ServerState.Stopped);

    expect(stopped).toMatchObject({ problem: { sentence: 'another project uses port 5173.', action: { do: ProblemAction.OtherPort } } });
  });

  it('sends no problem while the server restarts', () => {
    const [restarting] = shownFor(Step.Respawn, context('anything'));

    expect(restarting).not.toHaveProperty('problem');
  });
});
