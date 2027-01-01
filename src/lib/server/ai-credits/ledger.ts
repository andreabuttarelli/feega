type RpcResult = { data: unknown; error: { code?: string; message: string } | null };

export type LedgerRpc = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<RpcResult> | Promise<RpcResult> };

export enum Reserve {
  Ok = 'ok',
  Insufficient = 'insufficient',
  TrialOnly = 'trial_only',
  OrgMinute = 'org_minute',
  OrgDay = 'org_day',
  UserMinute = 'user_minute',
  UserDay = 'user_day'
}

export type RateLimits = { orgMinute: number; orgDay: number; userMinute: number; userDay: number };

export type Hold = { orgId: string; userId: string | null; requestId: string; model: string; credits: number; limits: RateLimits };

export type Closed = { settled: number; released: number; unbilledMillicredits: number };

export type Ledger = {
  balance: (orgId: string) => Promise<number>;
  reserve: (hold: Hold) => Promise<Reserve>;
  markForwarded: (requestId: string) => Promise<void>;
  progress: (requestId: string, millicredits: number) => Promise<void>;
  settle: (requestId: string, millicredits: number) => Promise<number>;
  release: (requestId: string) => Promise<void>;
  closeStale: (olderThanMinutes: number) => Promise<Closed>;
  grantCheckout: (orgId: string, credits: number, checkoutId: string) => Promise<boolean>;
};

export async function called(db: LedgerRpc, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(name, args);
  if (error) {
    throw new Error(`${name}: ${error.message}`);
  }

  return data;
}

const firstRow = <T>(data: unknown): T => (Array.isArray(data) ? data[0] : data) as T;

export const ledgerOf = (db: LedgerRpc): Ledger => ({
  balance: async (orgId) => Number(await called(db, 'org_credit_balance', { _org_id: orgId })) || 0,
  reserve: async ({ orgId, userId, requestId, model, credits, limits }) => {
    const data = await called(db, 'reserve_ai_credits', {
      _org_id: orgId,
      _user_id: userId,
      _request_id: requestId,
      _model: model,
      _reserve: credits,
      _org_per_minute: limits.orgMinute,
      _org_per_day: limits.orgDay,
      _user_per_minute: limits.userMinute,
      _user_per_day: limits.userDay
    });

    return firstRow<{ outcome: Reserve }>(data).outcome;
  },
  markForwarded: async (requestId) => void (await called(db, 'mark_ai_forwarded', { _request_id: requestId })),
  progress: async (requestId, millicredits) => void (await called(db, 'record_ai_progress', { _request_id: requestId, _millicredits: millicredits })),
  settle: async (requestId, millicredits) => Number(await called(db, 'settle_ai_credits', { _request_id: requestId, _millicredits: millicredits })) || 0,
  release: async (requestId) => void (await called(db, 'release_ai_credits', { _request_id: requestId })),
  closeStale: async (olderThanMinutes) => {
    const row = firstRow<{ settled: number; released: number; unbilled_millicredits: number }>(await called(db, 'close_stale_ai_holds', { _older_than: `${olderThanMinutes} minutes` }));

    return { settled: Number(row?.settled) || 0, released: Number(row?.released) || 0, unbilledMillicredits: Number(row?.unbilled_millicredits) || 0 };
  },
  grantCheckout: async (orgId, credits, checkoutId) => (await called(db, 'grant_checkout_credits', { _org_id: orgId, _credits: credits, _checkout_id: checkoutId })) === true
});
