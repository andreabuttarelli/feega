import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { ORG, openLedgerDb, type LedgerDb } from './ledger-db.fixture';
import { tagHolds } from './ledger-db';
import type { LedgerRpc } from './ledger';
import { UsageKind, usageByPerson } from './usage-by-person';

const MIGRATION = join(process.cwd(), 'supabase/migrations/20270101130000_usage_by_person.sql');
const ALICE = '22222222-2222-4222-8222-222222222222';
const BOB = '33333333-3333-4333-8333-333333333333';
const PROJ_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PROJ_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NO_LIMITS = [1_000_000, 1_000_000, 1_000_000, 1_000_000];

const openWithUsage = async (): Promise<LedgerDb> => {
  const ledger = await openLedgerDb();
  await ledger.db.exec(readFileSync(MIGRATION, 'utf8'));

  return ledger;
};

const reserveAs = async (ledger: LedgerDb, userId: string | null, requestId: string, model: string, credits = 5) => {
  await ledger.db.query('select * from public.reserve_ai_credits($1, $2, $3, $4, $5, $6, $7, $8, $9)', [ORG, userId, requestId, model, credits, ...NO_LIMITS]);
};

const pgliteRpc = (ledger: LedgerDb): LedgerRpc => ({
  rpc: async (name, args) => {
    try {
      const { rows } = await ledger.db.query(`select * from public.${name}($1, $2)`, [args._org_id, args._since]);

      return { data: rows, error: null };
    } catch (error) {
      const err = error as { code?: string; message: string };

      return { data: null, error: { code: err.code, message: err.message } };
    }
  }
});

const pgliteTagClient = (ledger: LedgerDb): SupabaseClient =>
  ({
    from: (table: string) => ({
      update: (patch: Record<string, string>) => ({
        in: async (col: string, val: string[]) => {
          const keys = Object.keys(patch);
          const sets = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');
          try {
            await ledger.db.query(`update public.${table} set ${sets} where ${col} = any($${keys.length + 1})`, [...keys.map((key) => patch[key]), val]);

            return { error: null };
          } catch (error) {
            const err = error as { code?: string; message: string };

            return { error: { code: err.code, message: err.message } };
          }
        }
      })
    })
  }) as unknown as SupabaseClient;

describe('usage by person in a real Postgres', () => {
  it('sums settled millicredits by person, project and kind equal to the org settled total', async () => {
    const ledger = await openWithUsage();
    await ledger.grantPack(500);
    const tagClient = pgliteTagClient(ledger);

    await reserveAs(ledger, ALICE, 'ai-1', 'claude-sonnet-5-6');
    await tagHolds(tagClient, ['ai-1'], { projectId: PROJ_A });
    await ledger.settle('ai-1', 1200);

    await reserveAs(ledger, ALICE, 'ai-2', 'claude-sonnet-5-6');
    await tagHolds(tagClient, ['ai-2'], { projectId: PROJ_A });
    await ledger.settle('ai-2', 800);

    await reserveAs(ledger, BOB, 'ai-3', 'openai/gpt-6.2-sol');
    await ledger.settle('ai-3', 500);

    await reserveAs(ledger, null, 'cloud-1', 'machine');
    await tagHolds(tagClient, ['cloud-1'], { projectId: PROJ_B, spentBy: ALICE });
    await ledger.settle('cloud-1', 333);

    await reserveAs(ledger, ALICE, 'open-1', 'claude-sonnet-5-6');
    await tagHolds(tagClient, ['open-1'], { projectId: PROJ_A });

    await reserveAs(ledger, BOB, 'released-1', 'claude-sonnet-5-6');
    await ledger.db.query('select public.release_ai_credits($1)', ['released-1']);

    await reserveAs(ledger, ALICE, 'old-1', 'claude-sonnet-5-6');
    await ledger.settle('old-1', 999);
    await ledger.db.query(`update public.ai_request_holds set created_at = now() - interval '61 days', closed_at = now() - interval '60 days' where request_id = 'old-1'`);

    await reserveAs(ledger, BOB, 'late-1', 'claude-sonnet-5-6');
    await ledger.db.query(`update public.ai_request_holds set created_at = now() - interval '40 days' where request_id = 'late-1'`);
    await ledger.settle('late-1', 250);

    const sinceMs = Date.now() - 86_400_000;
    const rows = await usageByPerson(pgliteRpc(ledger), ORG, sinceMs);
    const { rows: totals } = await ledger.db.query<{ total: string }>(`select coalesce(sum(millicredits), 0)::bigint as total from public.ai_request_holds where org_id = $1 and status = 'settled' and closed_at >= $2`, [ORG, new Date(sinceMs).toISOString()]);

    expect(rows).toHaveLength(3);
    expect(rows).toContainEqual({ person: ALICE, project: PROJ_A, kind: UsageKind.Ai, millicredits: 2000 });
    expect(rows).toContainEqual({ person: BOB, project: null, kind: UsageKind.Ai, millicredits: 750 });
    expect(rows).toContainEqual({ person: ALICE, project: PROJ_B, kind: UsageKind.Cloud, millicredits: 333 });
    expect(rows.reduce((sum, row) => sum + row.millicredits, 0)).toBe(Number(totals[0].total));
  });

  it('refuses execution of org_usage_by_person to anon and authenticated', async () => {
    const ledger = await openWithUsage();

    for (const role of ['anon', 'authenticated']) {
      await ledger.db.exec(`set role ${role}`);
      await expect(ledger.db.query('select * from public.org_usage_by_person($1, now())', [ORG])).rejects.toThrow(/permission denied/i);
      await ledger.db.exec('reset role');
    }
  });

  it('leaves charging untouched when the new migration has not been run yet', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(50);

    await reserveAs(ledger, ALICE, 'ai-before', 'claude-sonnet-5-6');
    await expect(tagHolds(pgliteTagClient(ledger), ['ai-before'], { projectId: PROJ_A, spentBy: ALICE })).resolves.toBeUndefined();
    const taken = await ledger.settle('ai-before', 2000);

    expect(taken).toBe(2);
    expect(await ledger.statusOf('ai-before')).toBe('settled');
    expect(await usageByPerson(pgliteRpc(ledger), ORG, Date.now() - 86_400_000)).toEqual([]);
  });

  it('returns an empty list when PostgREST reports the function missing', async () => {
    const rpc: LedgerRpc = { rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'not found' } }) };

    await expect(usageByPerson(rpc, ORG, 0)).resolves.toEqual([]);
  });

  it('logs and swallows unexpected failures when tagging a hold', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = {
      from: () => ({
        update: () => ({
          eq: async () => ({ error: { code: '08006', message: 'connection dropped' } })
        })
      })
    } as unknown as SupabaseClient;

    await expect(tagHolds(broken, ['req-1'], { projectId: PROJ_A })).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });
});
