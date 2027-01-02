export type QuotaWindow = { window?: string; percent: number; resetsAt?: string; group?: string };

export type AgentQuota = { windows: QuotaWindow[] };

export const QUOTA_STATUS = 'quota/status';

export const QUOTA_UPDATE = 'quota/status_update';

type Meter = { window?: string; usedPercent?: number; used?: number; limit?: number; status?: string; resetsAt?: string };

type Pool = { poolId?: string; label?: string; meters?: Meter[] };

const MAIN_POOLS = new Set(['plan', 'codex']);
const FULL = 100;

const percentOf = ({ usedPercent, status, used, limit }: Meter): number | null => {
  if (typeof usedPercent === 'number') {
    return usedPercent;
  }
  if (status === 'exceeded') {
    return FULL;
  }

  return typeof used === 'number' && limit ? (FULL * used) / limit : null;
};

const windowsOf = ({ poolId, label, meters }: Pool): QuotaWindow[] =>
  (meters ?? []).flatMap((meter) => {
    const percent = percentOf(meter);
    if (percent === null) {
      return [];
    }
    const group = MAIN_POOLS.has(poolId ?? '') ? undefined : label;

    return [{ ...(meter.window && { window: meter.window }), percent, ...(meter.resetsAt && { resetsAt: meter.resetsAt }), ...(group && { group }) }];
  });

export const quotaOf = (reply: unknown): AgentQuota | null => {
  const pools = (reply as { pools?: Pool[] } | null | undefined)?.pools;

  return Array.isArray(pools) ? { windows: pools.flatMap(windowsOf) } : null;
};
