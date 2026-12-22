import { called, type LedgerRpc } from './ledger';

export type Buckets = { monthly: number; extra: number; monthlyEndsAt: string | null; monthlyTotal: number; machineUsed: number; aiUsed: number };

export type PlanLedger = {
  buckets: (orgId: string) => Promise<Buckets>;
  grantMonthly: (orgId: string, credits: number, invoiceId: string, periodEnd: Date, periodKey?: string) => Promise<boolean>;
  revokeMonthly: (invoiceId: string, refunded: number, paid: number) => Promise<number>;
};

type BucketsRow = { monthly: number; extra: number; monthly_ends_at: string | null; monthly_total: number; machine_used: number; ai_used: number };

export const bucketsOf = (data: unknown): Buckets => {
  const row = (Array.isArray(data) ? data[0] : data) as BucketsRow | null | undefined;

  return { monthly: Number(row?.monthly) || 0, extra: Number(row?.extra) || 0, monthlyEndsAt: row?.monthly_ends_at ?? null, monthlyTotal: Number(row?.monthly_total) || 0, machineUsed: Number(row?.machine_used) || 0, aiUsed: Number(row?.ai_used) || 0 };
};

export const planLedgerOf = (db: LedgerRpc): PlanLedger => ({
  buckets: async (orgId) => bucketsOf(await called(db, 'org_credit_buckets', { _org_id: orgId })),
  grantMonthly: async (orgId, credits, invoiceId, periodEnd, periodKey) =>
    (await called(db, 'grant_monthly_credits', { _org_id: orgId, _credits: credits, _invoice_id: invoiceId, _period_end: periodEnd.toISOString(), ...(periodKey && { _period_key: periodKey }) })) === true,
  revokeMonthly: async (invoiceId, refunded, paid) => Number(await called(db, 'revoke_monthly_credits', { _invoice_id: invoiceId, _refunded: refunded, _paid: paid })) || 0
});
