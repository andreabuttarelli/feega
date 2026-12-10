import { describe, expect, it } from 'vitest';
import { EXTEND_SLACK_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, WARNING_LEAD_MS } from './limits';
import { LeaseMove, leaseOf, warningIn } from './lease';
import { SandboxState } from './states';

const START = 1_000_000_000_000;
const MINUTE = 60_000;

const running = (over: Partial<{ state: SandboxState; deadlineMs: number | null; startedAtMs: number | null }> = {}) => ({
  state: SandboxState.Running,
  deadlineMs: START + IDLE_WINDOW_MS,
  startedAtMs: START,
  ...over
});

describe('the lease', () => {
  it('extends to now plus the idle window when the remaining time has dropped by a slack or more', () => {
    const now = START + 2 * MINUTE;

    expect(leaseOf(running(), now)).toEqual({ move: LeaseMove.Extend, deadlineMs: now + IDLE_WINDOW_MS, byMs: now + IDLE_WINDOW_MS - (START + IDLE_WINDOW_MS) });
  });

  it('skips when the gain would be under the slack, so a burst of edits costs one extension', () => {
    const now = START + EXTEND_SLACK_MS - 1;

    expect(leaseOf(running(), now)).toEqual({ move: LeaseMove.Skip });
  });

  it('never goes past the end of the session', () => {
    const now = START + MAX_SESSION_MS - MINUTE;
    const row = running({ deadlineMs: now + 30_000 });

    expect(leaseOf(row, now)).toMatchObject({ move: LeaseMove.Extend, deadlineMs: START + MAX_SESSION_MS });
  });

  it('refuses at the end of the session: a longer stay needs a human click', () => {
    const now = START + MAX_SESSION_MS;

    expect(leaseOf(running({ deadlineMs: START + MAX_SESSION_MS }), now)).toEqual({ move: LeaseMove.Refuse });
  });

  it('refuses every state but running', () => {
    for (const state of [SandboxState.Stopped, SandboxState.Stopping, SandboxState.Creating, SandboxState.Installing, SandboxState.Failed, SandboxState.Deleted]) {
      expect(leaseOf(running({ state }), START + 2 * MINUTE)).toEqual({ move: LeaseMove.Refuse });
    }
  });

  it('refuses a running row that has no deadline or start', () => {
    expect(leaseOf(running({ deadlineMs: null }), START)).toEqual({ move: LeaseMove.Refuse });
    expect(leaseOf(running({ startedAtMs: null }), START)).toEqual({ move: LeaseMove.Refuse });
  });
});

describe('the warning', () => {
  it('starts one warning lead before the deadline, derived from the stored deadline', () => {
    const deadline = START + IDLE_WINDOW_MS;

    expect(warningIn(deadline, deadline - WARNING_LEAD_MS - 1)).toBeNull();
    expect(warningIn(deadline, deadline - WARNING_LEAD_MS)).toBe(WARNING_LEAD_MS);
    expect(warningIn(deadline, deadline - 10_000)).toBe(10_000);
  });

  it('is zero once the deadline has passed, and null without a deadline', () => {
    expect(warningIn(START, START + 5)).toBe(0);
    expect(warningIn(null, START)).toBeNull();
  });
});
