import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { grantYearMonth, type MonthlyGrant } from './pro-credits';

const YEARLY_INTERVAL = 'year';
const ACTIVE = 'active';

type YearlyRow = { org_id: string; editors: number | null; period_end: string };

export async function grantYearlyMonths(db: Db, grant: MonthlyGrant, nowMs: number): Promise<number> {
  const { data, error } = await (db as unknown as SupabaseClient)
    .from('billing_subscriptions')
    .select('org_id, editors, period_end')
    .eq('billing_interval', YEARLY_INTERVAL)
    .eq('status', ACTIVE)
    .gt('period_end', new Date(nowMs).toISOString());
  if (error) {
    throw error;
  }

  let granted = 0;
  for (const row of (data ?? []) as YearlyRow[]) {
    const opened = await grantYearMonth(grant, { orgId: row.org_id, editors: row.editors ?? 0, periodEnd: new Date(row.period_end), nowMs });
    granted += Number(opened);
  }

  return granted;
}
