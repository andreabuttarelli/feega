import { describe, expect, it } from 'vitest';
import { AGENT37_IDLE_SECONDS, HOLD_FOR_SAVE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, MEMORY_GB, REAP_GRACE_MS, SANDBOX_TIMEOUT_MS, VCPUS, WARNING_LEAD_MS } from './limits';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const SECOND_MS = 1000;

describe('the sandbox limits', () => {
  it('are 2 vCPU and 4 GB, a 5 minute idle window and a 4 hour session', () => {
    expect([VCPUS, MEMORY_GB]).toEqual([2, 4]);
    expect(IDLE_WINDOW_MS).toBe(5 * 60 * 1000);
    expect(MAX_SESSION_MS).toBe(4 * 60 * 60 * 1000);
  });

  it('hold a stop for unsaved work for twenty minutes at most, and never run five hours in a row', () => {
    expect(HOLD_FOR_SAVE_MS).toBeLessThanOrEqual(20 * MINUTE_MS);
    expect(MAX_SESSION_MS + HOLD_FOR_SAVE_MS).toBeLessThanOrEqual(5 * HOUR_MS);
  });

  it('let Agent37 sleep a machine in half an hour if the reaper never runs, but not before the reaper would stop it', () => {
    expect(AGENT37_IDLE_SECONDS * SECOND_MS).toBeLessThanOrEqual(30 * MINUTE_MS);
    expect(AGENT37_IDLE_SECONDS * SECOND_MS).toBeGreaterThan(IDLE_WINDOW_MS + REAP_GRACE_MS);
  });

  it('start with a platform timeout no longer than the idle window, so a forgotten sandbox stops itself', () => {
    expect(SANDBOX_TIMEOUT_MS).toBeLessThanOrEqual(IDLE_WINDOW_MS);
    expect(WARNING_LEAD_MS).toBeLessThan(IDLE_WINDOW_MS);
  });
});
