export const USAGE_RETENTION_MONTHS = 24;
export const PURGE_BATCH_ROWS = 5000;
export const PURGE_MAX_BATCHES = 20;

const PURGE_FUNCTION = 'purge_usage_events';
const SWITCH_ON = 'on';

export enum Purge {
  Off = 'off',
  On = 'on'
}

export type PurgeDb = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: number | null; error: { message: string } | null }> };

export type PurgeReport = { enabled: boolean; deleted: number; batches: number; error?: string };

export const purgeOf = (value: string | undefined): Purge => (value === SWITCH_ON ? Purge.On : Purge.Off);

export function cutoffOf(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - USAGE_RETENTION_MONTHS);

  return cutoff;
}

export async function purgeUsageEvents(db: PurgeDb, now: Date, purge: Purge): Promise<PurgeReport> {
  if (purge === Purge.Off) {
    return { enabled: false, deleted: 0, batches: 0 };
  }

  const cutoff = cutoffOf(now).toISOString();
  let deleted = 0;
  let batches = 0;
  while (batches < PURGE_MAX_BATCHES) {
    const { data, error } = await db.rpc(PURGE_FUNCTION, { cutoff, batch_rows: PURGE_BATCH_ROWS });
    if (error) {
      return { enabled: true, deleted, batches, error: error.message };
    }

    batches += 1;
    deleted += data ?? 0;
    if ((data ?? 0) < PURGE_BATCH_ROWS) {
      break;
    }
  }

  return { enabled: true, deleted, batches };
}
