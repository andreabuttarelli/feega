import { describe, expect, it } from 'vitest';
import { InternalScope } from '$lib/admin/internal-scope';
import { Population } from '$lib/admin/stickiness';
import { sqlInsights, type Rpc } from './stats-sql';

describe('stickiness from SQL', () => {
  it('asks for the last 30 days without internal devices and reads numeric strings', async () => {
    const calls: [string, unknown][] = [];
    const rpc = (async (fn: string, args?: Record<string, unknown>) => (calls.push([fn, args]), [{ population: 'any', dau: '23.0', wau: '150', mau: '439' }])) as Rpc;

    const rows = await sqlInsights(rpc).stickiness!(new Date('2026-12-15T00:00:00Z'), InternalScope.Exclude);

    expect(calls).toEqual([['admin_stickiness', { p_now: '2026-12-15T00:00:00.000Z', p_exclude_internal: true }]]);
    expect(rows).toEqual([{ population: Population.Any, dau: 23, wau: 150, mau: 439 }]);
  });

  it('before the migration is applied it shows nothing instead of failing', async () => {
    const rpc = (async () => {
      throw new Error('function admin_stickiness does not exist');
    }) as Rpc;

    expect(await sqlInsights(rpc).stickiness!(new Date(), InternalScope.Exclude)).toBeNull();
  });
});
