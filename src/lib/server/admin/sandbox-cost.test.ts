import { ProviderKind } from '$lib/server/cloud-sandbox/provider';
import { describe, expect, it } from 'vitest';
import { sandboxCostOf, type SandboxSessionRow } from './sandbox-cost';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);
const MONTH_START = Date.UTC(2026, 11, 1);

const row = (over: Partial<SandboxSessionRow> = {}): SandboxSessionRow => ({ orgId: 'org-a', provider: ProviderKind.Vercel, startedAtMs: NOW - DAY, stoppedAtMs: NOW - DAY + 3_600_000, costMicros: 100_000, costIsWorstCase: false, ...over });

describe('the sandbox cost line of the admin billing page', () => {
  it('is zero with no sessions', () => {
    expect(sandboxCostOf([], NOW)).toEqual({ monthToDateMicros: 0, projectedMicros: 0, sessions: 0, running: 0, worstCaseBooked: 0, topOrgs: [] });
  });

  it('adds the sessions of the current month, and projects the month from the days gone', () => {
    const cost = sandboxCostOf([row({ costMicros: 100_000 }), row({ costMicros: 200_000, startedAtMs: MONTH_START + 1000, stoppedAtMs: MONTH_START + 2000 })], NOW);

    expect(cost.monthToDateMicros).toBe(300_000);
    expect(cost.projectedMicros).toBe(Math.round((300_000 / 9.5) * 31));
  });

  it('leaves out the sessions of earlier months', () => {
    expect(sandboxCostOf([row({ startedAtMs: MONTH_START - DAY, stoppedAtMs: MONTH_START - DAY + 1000 })], NOW).monthToDateMicros).toBe(0);
  });

  it('counts running sessions at worst case, and says how many there are', () => {
    const cost = sandboxCostOf([row({ stoppedAtMs: null, costMicros: 0, startedAtMs: NOW - 3_600_000 })], NOW);

    expect(cost.running).toBe(1);
    expect(cost.monthToDateMicros).toBe(340_800);
  });

  it('counts the sessions booked at worst case because the provider data was missing', () => {
    expect(sandboxCostOf([row({ costIsWorstCase: true }), row()], NOW).worstCaseBooked).toBe(1);
  });

  it('ranks the five orgs that spent most', () => {
    const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((org, index) => row({ orgId: org, costMicros: (index + 1) * 1000 }));

    expect(sandboxCostOf(rows, NOW).topOrgs.map((org) => org.orgId)).toEqual(['f', 'e', 'd', 'c', 'b']);
  });
});
