import { describe, expect, it } from 'vitest';
import { quotaOf } from './quota';

const meter = (over: Record<string, unknown>) => ({ meterId: 'five_hour', label: '5-hour limit', window: 'PT5H', ...over });

describe('what an agent says about its limits', () => {
  it('keeps each window with a number, its reset and the model it is for', () => {
    const raw = { pools: [{ poolId: 'plan', label: 'Plan usage', meters: [meter({ usedPercent: 41.5, resetsAt: '2027-01-02T15:00:00.000Z' })] }, { poolId: 'seven_day_opus', label: 'Opus weekly', meters: [meter({ window: 'P7D', usedPercent: 12 })] }] };

    expect(quotaOf(raw)).toEqual({ windows: [{ window: 'PT5H', percent: 41.5, resetsAt: '2027-01-02T15:00:00.000Z' }, { window: 'P7D', percent: 12, group: 'Opus weekly' }] });
  });

  it('reads a reached limit as full and drops a meter that has no number', () => {
    const raw = { pools: [{ poolId: 'codex', meters: [meter({ status: 'exceeded' }), meter({ window: 'P7D' })] }, { poolId: 'credits', label: 'Credits', meters: [meter({ used: 5, limit: 20, window: 'P1M' })] }] };

    expect(quotaOf(raw)).toEqual({ windows: [{ window: 'PT5H', percent: 100 }, { window: 'P1M', percent: 25, group: 'Credits' }] });
  });

  it('has nothing to say for a reply of another shape', () => {
    expect(quotaOf(null)).toBeNull();
    expect(quotaOf({})).toBeNull();
    expect(quotaOf({ pools: [] })).toEqual({ windows: [] });
  });
});
