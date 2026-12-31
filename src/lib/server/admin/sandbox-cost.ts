import type { MachineSize } from '$lib/machine-rates';
import { runningCost } from '$lib/server/cloud-sandbox/cost';

import type { ProviderKind } from '$lib/server/cloud-sandbox/provider';

export type SandboxSessionRow = { orgId: string; provider: ProviderKind; size?: MachineSize; startedAtMs: number; stoppedAtMs: number | null; costMicros: number; costIsWorstCase: boolean };

export type SandboxCost = {
  monthToDateMicros: number;
  projectedMicros: number;
  sessions: number;
  running: number;
  worstCaseBooked: number;
  topOrgs: { orgId: string; micros: number }[];
};

export type SandboxCostSource = { sessionsSince: (sinceMs: number) => Promise<SandboxSessionRow[]> };

const TOP_ORGS = 5;
const MS_PER_DAY = 86_400_000;

function monthOf(nowMs: number) {
  const now = new Date(nowMs);
  const startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();

  return { startMs, days };
}

export function sandboxCostOf(rows: SandboxSessionRow[], nowMs: number): SandboxCost {
  const { startMs, days } = monthOf(nowMs);
  const month = rows.filter((row) => row.startedAtMs >= startMs);
  const micros = (row: SandboxSessionRow) => (row.stoppedAtMs === null ? runningCost(row, nowMs) : row.costMicros);
  const perOrg = new Map<string, number>();

  for (const row of month) {
    perOrg.set(row.orgId, (perOrg.get(row.orgId) ?? 0) + micros(row));
  }

  const monthToDateMicros = month.reduce((sum, row) => sum + micros(row), 0);
  const elapsedDays = (nowMs - startMs) / MS_PER_DAY;

  return {
    monthToDateMicros,
    projectedMicros: elapsedDays > 0 ? Math.round((monthToDateMicros / elapsedDays) * days) : 0,
    sessions: month.length,
    running: month.filter((row) => row.stoppedAtMs === null).length,
    worstCaseBooked: month.filter((row) => row.costIsWorstCase).length,
    topOrgs: [...perOrg].map(([orgId, orgMicros]) => ({ orgId, micros: orgMicros })).sort((a, b) => b.micros - a.micros).slice(0, TOP_ORGS)
  };
}
