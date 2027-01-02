import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { ledgerOf, type Ledger, type LedgerRpc } from './ledger';
import { planLedgerOf, type PlanLedger } from './plan-ledger';
import type { HoldMeta } from './usage-by-person';

const USE_PATH = 'src/lib/server/ai-credits/ledger-db.ts';
const MISSING_COLUMN_CODES: readonly string[] = ['42703', 'PGRST204'];

const serviceDb = (): SupabaseClient => createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!);

const rpc = (): LedgerRpc => serviceDb() as unknown as LedgerRpc;

export const usageDb = (): LedgerRpc => rpc();

export async function tagHolds(db: SupabaseClient, requestIds: string[], meta: HoldMeta): Promise<void> {
  const patch: Record<string, string> = {};
  if (meta.projectId) {
    patch.project_id = meta.projectId;
  }
  if (meta.spentBy) {
    patch.spent_by = meta.spentBy;
  }
  if (Object.keys(patch).length === 0) {
    return;
  }

  try {
    const { error } = await db.from('ai_request_holds').update(patch).in('request_id', requestIds);
    if (error && !MISSING_COLUMN_CODES.includes(error.code ?? '')) {
      console.error(JSON.stringify({ event: 'hold_tag_failed', requestIds, code: error.code, message: error.message }));
    }
  } catch (error) {
    console.error(JSON.stringify({ event: 'hold_tag_failed', requestIds, error: String(error) }));
  }
}

export const tagHoldFor = (requestId: string, meta: HoldMeta): Promise<void> => tagHolds(serviceDb(), [requestId], meta);

export const creditLedger = (): Ledger => ledgerOf(rpc());

export const planLedger = (): PlanLedger => planLedgerOf(rpc());

const MACHINE_NOTE = 'Feega machine';
const MICROS_PER_CREDIT = 10_000;
const PAGE = 1000;
const MAX_PAGES = 30;

export type AiDebit = { orgId: string; atMs: number; micros: number };

export async function aiDebitsSince(sinceMs: number): Promise<AiDebit[] | null> {
  const db = createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!);
  const debits: AiDebit[] = [];

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await db
      .from('credit_ledger')
      .select('amount, created_at, org_id')
      .eq('kind', 'debit')
      .eq('source', 'ai_usage')
      .neq('note', MACHINE_NOTE)
      .gte('created_at', new Date(sinceMs).toISOString())
      .order('created_at', { ascending: true })
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error || !data) {
      return null;
    }

    debits.push(...data.map((row) => ({ orgId: row.org_id as string, atMs: Date.parse(row.created_at as string), micros: Number(row.amount) * MICROS_PER_CREDIT })));
    if (data.length < PAGE) {
      return debits;
    }
  }

  return null;
}

const PURCHASE_SOURCES = ['one_time_purchase', 'subscription_renewal', 'monthly_credits'];
const SEPARATOR = ',';

export async function payingOrgs(sandboxOrgIds: string | undefined): Promise<ReadonlySet<string> | null> {
  const db = createServiceRoleDb(SERVICE_ROLE_USES.find((use) => use.path.startsWith(USE_PATH))!);
  const orgs = new Set<string>();

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await db
      .from('credit_ledger')
      .select('org_id')
      .eq('kind', 'grant')
      .in('source', PURCHASE_SOURCES)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('id', { ascending: true })
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error || !data) {
      return null;
    }

    data.forEach((row) => orgs.add(row.org_id as string));
    if (data.length < PAGE) {
      break;
    }
  }

  (sandboxOrgIds ?? '').split(SEPARATOR).map((id) => id.trim()).filter(Boolean).forEach((id) => orgs.delete(id));

  return orgs;
}
