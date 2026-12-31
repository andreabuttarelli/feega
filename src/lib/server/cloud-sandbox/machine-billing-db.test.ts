import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '$lib/machine-rates';
import { machinesOf } from './machine-billing-db';

const START = Date.UTC(2026, 11, 23, 12, 0, 0);
const NOW = START + 60 * MINUTE_MS;

const raw = (over: Record<string, unknown> = {}) => ({ id: 's1', org_id: 'o1', provider: 'vercel', state: 'running', started_at: new Date(START).toISOString(), stopped_at: null, charged_minutes: 0, size: '4vcpu-16gb', ...over });

describe('which machine rows are owed a charge', () => {
  it('a running row is charged to now', () => {
    expect(machinesOf([raw()], NOW)).toEqual([{ id: 's1', orgId: 'o1', provider: 'vercel', startedAtMs: START, chargedMinutes: 0, endedAtMs: null, size: '4vcpu-16gb' }]);
  });

  it('a stopped row is charged to its stop while minutes are owed', () => {
    const stoppedAt = new Date(START + 5 * MINUTE_MS + 1_000).toISOString();

    expect(machinesOf([raw({ state: 'stopped', stopped_at: stoppedAt, charged_minutes: 3 })], NOW)).toMatchObject([{ endedAtMs: START + 5 * MINUTE_MS + 1_000, chargedMinutes: 3 }]);
  });

  it('a stopped row that is paid up is left out', () => {
    const stoppedAt = new Date(START + 5 * MINUTE_MS).toISOString();

    expect(machinesOf([raw({ state: 'stopped', stopped_at: stoppedAt, charged_minutes: 5 })], NOW)).toEqual([]);
  });

  it('a row that never started is left out', () => {
    expect(machinesOf([raw({ state: 'stopped', started_at: null, stopped_at: new Date(NOW).toISOString() })], NOW)).toEqual([]);
  });

  it('a row of an unknown provider is left out', () => {
    expect(machinesOf([raw({ provider: 'nowhere' })], NOW)).toEqual([]);
  });
});
