import { describe, expect, it } from 'vitest';
import { ServerAction, ServerState } from '../messages';
import { actionsOf, mainActionOf } from './server-look';

describe('the one main action on the phone server card', () => {
  it('starts a stopped server', () => {
    expect(mainActionOf(actionsOf(ServerState.Stopped, false))).toBe(ServerAction.Start);
  });

  it.each([ServerState.Detecting, ServerState.Installing, ServerState.Starting, ServerState.Restarting])('shows the logs while the server is %s', (state) => {
    expect(mainActionOf(actionsOf(state, false))).toBe(ServerAction.ShowLogs);
  });
});
