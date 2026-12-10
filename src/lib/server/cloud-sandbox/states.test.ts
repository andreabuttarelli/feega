import { describe, expect, it } from 'vitest';
import { SandboxState, canMove, isLive } from './states';

describe('the sandbox states', () => {
  it('walk creating, installing, starting, running, stopping, stopped', () => {
    expect(canMove(SandboxState.Creating, SandboxState.Installing)).toBe(true);
    expect(canMove(SandboxState.Installing, SandboxState.Starting)).toBe(true);
    expect(canMove(SandboxState.Starting, SandboxState.Running)).toBe(true);
    expect(canMove(SandboxState.Running, SandboxState.Stopping)).toBe(true);
    expect(canMove(SandboxState.Stopping, SandboxState.Stopped)).toBe(true);
  });

  it('close from any live state when the provider reports the sandbox already stopped', () => {
    for (const state of [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting, SandboxState.Running, SandboxState.Warning, SandboxState.Stopping]) {
      expect(canMove(state, SandboxState.Stopped)).toBe(true);
    }
    expect(canMove(SandboxState.Failed, SandboxState.Stopped)).toBe(false);
  });

  it('start again from stopped, failed or deleted, never from a live state', () => {
    expect(canMove(SandboxState.Stopped, SandboxState.Creating)).toBe(true);
    expect(canMove(SandboxState.Failed, SandboxState.Creating)).toBe(true);
    expect(canMove(SandboxState.Deleted, SandboxState.Creating)).toBe(true);
    expect(canMove(SandboxState.Running, SandboxState.Creating)).toBe(false);
    expect(canMove(SandboxState.Installing, SandboxState.Creating)).toBe(false);
  });

  it('never go backwards from stopped to running without waking', () => {
    expect(canMove(SandboxState.Stopped, SandboxState.Running)).toBe(false);
    expect(canMove(SandboxState.Stopped, SandboxState.Starting)).toBe(true);
  });

  it('know which states cost money', () => {
    expect([SandboxState.Installing, SandboxState.Starting, SandboxState.Running, SandboxState.Warning, SandboxState.Stopping].every(isLive)).toBe(true);
    expect([SandboxState.Stopped, SandboxState.Failed, SandboxState.Deleted].some(isLive)).toBe(false);
  });
});
