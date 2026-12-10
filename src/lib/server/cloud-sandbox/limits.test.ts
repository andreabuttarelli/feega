import { describe, expect, it } from 'vitest';
import { IDLE_WINDOW_MS, MAX_SESSION_MS, MEMORY_GB, SANDBOX_TIMEOUT_MS, VCPUS, WARNING_LEAD_MS } from './limits';

describe('the sandbox limits', () => {
  it('are 2 vCPU and 4 GB, a 5 minute idle window and a 4 hour session', () => {
    expect([VCPUS, MEMORY_GB]).toEqual([2, 4]);
    expect(IDLE_WINDOW_MS).toBe(5 * 60 * 1000);
    expect(MAX_SESSION_MS).toBe(4 * 60 * 60 * 1000);
  });

  it('start with a platform timeout no longer than the idle window, so a forgotten sandbox stops itself', () => {
    expect(SANDBOX_TIMEOUT_MS).toBeLessThanOrEqual(IDLE_WINDOW_MS);
    expect(WARNING_LEAD_MS).toBeLessThan(IDLE_WINDOW_MS);
  });
});
