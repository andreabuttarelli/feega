import type { SupabaseClient } from '@supabase/supabase-js';

export async function orgCreditBalance(supabase: SupabaseClient, orgId: string): Promise<number> {
  const { data, error } = await supabase.rpc('org_credit_balance', { _org_id: orgId });
  if (error) throw new Error(`org_credit_balance failed: ${error.message}`);
  return Number(data ?? 0);
}

export type CreditBuckets = { monthly: number; extra: number; monthlyEndsAt: string | null; aiUsed: number; machineUsed: number };

export async function orgCreditBuckets(supabase: SupabaseClient, orgId: string): Promise<CreditBuckets> {
  const { data, error } = await supabase.rpc('org_credit_buckets', { _org_id: orgId });
  if (error) throw new Error(`org_credit_buckets failed: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as { monthly?: number; extra?: number; monthly_ends_at?: string | null; ai_used?: number; machine_used?: number } | null;

  return { monthly: Number(row?.monthly ?? 0), extra: Number(row?.extra ?? 0), monthlyEndsAt: row?.monthly_ends_at ?? null, aiUsed: Number(row?.ai_used ?? 0), machineUsed: Number(row?.machine_used ?? 0) };
}
