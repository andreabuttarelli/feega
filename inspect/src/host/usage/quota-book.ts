import type { AgentQuota } from './quota';

export type QuotaReading = { quota?: AgentQuota; signedOut?: true; at: number };

export type QuotaSource = { agent: string; read: () => Promise<AgentQuota | null> };

export type QuotaBook = {
  ask: (sources: QuotaSource[]) => Promise<void>;
  heard: (agent: string, quota: AgentQuota) => void;
  all: () => Record<string, QuotaReading>;
};

const ASK_AGAIN_MS = 60_000;
const AUTH_REQUIRED = -32000;

export function quotaBook(now: () => number): QuotaBook {
  const readings = new Map<string, QuotaReading>();
  const askedAt = new Map<string, number>();

  const heard = (agent: string, quota: AgentQuota) => void readings.set(agent, { quota, at: now() });

  const answered = async ({ agent, read }: QuotaSource): Promise<void> => {
    try {
      const quota = await read();
      quota && heard(agent, quota);
    } catch (error) {
      if ((error as { code?: number }).code === AUTH_REQUIRED) {
        readings.set(agent, { signedOut: true, at: now() });
      }
    }
  };

  const due = ({ agent }: QuotaSource): boolean => {
    const last = askedAt.get(agent);
    if (last !== undefined && now() - last < ASK_AGAIN_MS) {
      return false;
    }
    askedAt.set(agent, now());

    return true;
  };

  const ask = async (sources: QuotaSource[]) => void (await Promise.all(sources.filter(due).map(answered)));

  return { ask, heard, all: () => Object.fromEntries(readings) };
}
