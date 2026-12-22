import { describe, expect, it, vi } from 'vitest';
import { PURGE_BATCH_ROWS, PURGE_MAX_BATCHES, Purge, USAGE_RETENTION_MONTHS, cutoffOf, purgeOf, purgeUsageEvents } from './retention';

const NOW = new Date('2026-12-22T10:00:00Z');

function dbDeleting(...batches: (number | Error)[]) {
  const rpc = vi.fn(async () => {
    const next = batches.shift() ?? 0;

    return next instanceof Error ? { data: null, error: { message: next.message } } : { data: next, error: null };
  });

  return { rpc, db: { rpc } };
}

describe('purgeUsageEvents', () => {
  it('keeps 24 months', () => {
    expect(USAGE_RETENTION_MONTHS).toBe(24);
    expect(cutoffOf(NOW).toISOString()).toBe('2024-12-22T10:00:00.000Z');
  });

  it('deletes nothing while it is off', async () => {
    const { rpc, db } = dbDeleting(PURGE_BATCH_ROWS);

    expect(await purgeUsageEvents(db, NOW, Purge.Off)).toEqual({ enabled: false, deleted: 0, batches: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('is off unless the switch says exactly on', () => {
    expect(purgeOf(undefined)).toBe(Purge.Off);
    expect(purgeOf('1')).toBe(Purge.Off);
    expect(purgeOf('on')).toBe(Purge.On);
  });

  it('deletes in small batches until one comes back short', async () => {
    const { rpc, db } = dbDeleting(PURGE_BATCH_ROWS, PURGE_BATCH_ROWS, 12);

    const out = await purgeUsageEvents(db, NOW, Purge.On);

    expect(out).toEqual({ enabled: true, deleted: PURGE_BATCH_ROWS * 2 + 12, batches: 3 });
    expect(rpc).toHaveBeenCalledWith('purge_usage_events', { cutoff: '2024-12-22T10:00:00.000Z', batch_rows: PURGE_BATCH_ROWS });
  });

  it('stops at the batch cap and finishes on the next run', async () => {
    const { rpc, db } = dbDeleting(...Array(PURGE_MAX_BATCHES + 5).fill(PURGE_BATCH_ROWS));

    const out = await purgeUsageEvents(db, NOW, Purge.On);

    expect(out.batches).toBe(PURGE_MAX_BATCHES);
    expect(rpc).toHaveBeenCalledTimes(PURGE_MAX_BATCHES);
  });

  it('keeps what it deleted and reports the error when a batch times out', async () => {
    const { db } = dbDeleting(PURGE_BATCH_ROWS, new Error('canceling statement due to statement timeout'));

    const out = await purgeUsageEvents(db, NOW, Purge.On);

    expect(out).toMatchObject({ deleted: PURGE_BATCH_ROWS, batches: 1, error: 'canceling statement due to statement timeout' });
  });
});
