import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { machinesStopAt } from './credits-out';

const clientOf = (result: { data: unknown; error: unknown }) => {
  const chain: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'is', 'not']) {
    chain[name] = () => chain;
  }
  chain.then = (resolve: (value: unknown) => void) => resolve(result);

  return { from: () => chain } as unknown as SupabaseClient;
};

describe('when the machines of a team stop for lack of credits', () => {
  it('is one hour after the first machine found the credits out', async () => {
    const rows = [{ credits_out_at: '2026-12-23T14:30:00.000Z' }, { credits_out_at: '2026-12-23T14:10:00.000Z' }];

    expect(await machinesStopAt(clientOf({ data: rows, error: null }), 'org')).toBe('2026-12-23T15:10:00.000Z');
  });

  it('is nothing when no machine is waiting', async () => {
    expect(await machinesStopAt(clientOf({ data: [], error: null }), 'org')).toBeNull();
  });

  it('is nothing when the rows cannot be read', async () => {
    expect(await machinesStopAt(clientOf({ data: null, error: { message: 'x' } }), 'org')).toBeNull();
  });
});
