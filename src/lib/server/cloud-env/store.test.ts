import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EnvProblem } from './problem';
import { envOf } from './store';

type Reply = { data: { name: string; value: string }[] | null; error: { code: string; message: string } | null };

const VARS: Reply = { data: [{ name: 'API_KEY', value: 'k' }], error: null };
const LOST: Reply = { data: null, error: { code: '', message: 'TypeError: fetch failed' } };
const BROKEN: Reply = { data: null, error: { code: '22000', message: 'decryption failed for secret-value' } };

const dbWith = (...replies: Reply[]) => {
  const rpc = vi.fn(async () => (replies.length > 1 ? replies.shift() : replies[0]) as Reply);

  return { rpc, db: { rpc } as unknown as SupabaseClient };
};

const noPause = async () => undefined;

const failureOf = (db: SupabaseClient) => envOf(db, 'p1', noPause).then(() => null, (error: unknown) => error);

describe('reading the variables of a project', () => {
  afterEach(() => vi.restoreAllMocks());

  it('tries again when the database does not answer once', async () => {
    const { db, rpc } = dbWith(LOST, VARS);

    expect(await envOf(db, 'p1', noPause)).toEqual({ API_KEY: 'k' });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('never blames a variable when the database stays away', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { db, rpc } = dbWith(LOST);

    const failure = await failureOf(db);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(EnvProblem);
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it('asks for a new value only when the stored one cannot be read, and logs no content', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { db, rpc } = dbWith(BROKEN);

    expect(await failureOf(db)).toBeInstanceOf(EnvProblem);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain('22000');
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret-value');
  });
});
