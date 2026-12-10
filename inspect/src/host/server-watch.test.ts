import { describe, expect, it } from 'vitest';
import { ServerAction, ServerState, ToView } from '../messages';
import { Step } from './restart-watch';
import { refusedReason, shownFor } from './server-watch';

describe('refusedReason', () => {
  it('shows the last lines the dev server printed under why it stopped', () => {
    expect(refusedReason('the dev server exited (0)', 'failed to load config from /app/vite.config.js\nError: boom')).toBe('the dev server exited (0)\nfailed to load config from /app/vite.config.js\nError: boom');
  });

  it('shows the output without terminal colours', () => {
    expect(refusedReason('the dev server exited (0)', '\x1b[31mfailed to load config\x1b[39m')).toBe('the dev server exited (0)\nfailed to load config');
  });

  it('is only why it stopped when it printed nothing', () => {
    expect(refusedReason('the dev server exited (0)', '')).toBe('the dev server exited (0)');
  });
});

describe('shownFor', () => {
  const own = { info: undefined, output: '', exit: null, upstream: 'http://127.0.0.1:5173/', attached: false };

  it('a restart shows the restarting state', () => {
    expect(shownFor(Step.Restarting, own)).toEqual([{ kind: ToView.Server, state: ServerState.Restarting, reason: undefined, info: undefined }]);
  });

  it('the end of a restart clears the notice and reloads the page', () => {
    expect(shownFor(Step.Reload, own).slice(-2)).toEqual([{ kind: ToView.DevStopped, stop: null }, { kind: ToView.Reload }]);
  });

  it('nothing happening shows nothing', () => {
    expect(shownFor(Step.None, own)).toEqual([]);
  });

  it('a dead process says why it died and that Feega restarts it', () => {
    const shown = shownFor(Step.Respawn, { ...own, exit: { code: 1, signal: null }, output: 'Error: boom' });

    expect(shown).toContainEqual({ kind: ToView.DevStopped, stop: expect.objectContaining({ detail: 'The dev server exited with code 1. Feega is restarting it.', output: 'Error: boom', action: null }) });
  });

  it('giving up shows the server as stopped with a Restart action', () => {
    const shown = shownFor(Step.GiveUp, { ...own, exit: { code: 1, signal: null }, output: 'boom' });

    expect(shown[0]).toMatchObject({ state: ServerState.Stopped, reason: 'boom' });
    expect(shown).toContainEqual({ kind: ToView.DevStopped, stop: expect.objectContaining({ output: 'boom', action: { kind: ServerAction.Start, label: 'Restart' } }) });
  });

  it('a server Feega only attached to that goes quiet is unreachable, not restarting', () => {
    const shown = shownFor(Step.Restarting, { ...own, attached: true });

    expect(shown).toContainEqual({ kind: ToView.DevStopped, stop: expect.objectContaining({ detail: expect.stringContaining('Nothing answers on http://127.0.0.1:5173/'), action: expect.objectContaining({ kind: ServerAction.RestartUnderFeega }) }) });
  });
});
