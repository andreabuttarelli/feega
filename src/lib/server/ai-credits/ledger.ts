type RpcResult = { data: unknown; error: { message: string } | null };

export type LedgerRpc = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<RpcResult> | Promise<RpcResult> };

export type Ledger = {
  balance: (orgId: string) => Promise<number>;
  debit: (orgId: string, credits: number, requestId: string) => Promise<number>;
  grantCheckout: (orgId: string, credits: number, checkoutId: string) => Promise<boolean>;
};

async function called(db: LedgerRpc, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await db.rpc(name, args);
  if (error) {
    throw new Error(`${name}: ${error.message}`);
  }

  return data;
}

export const ledgerOf = (db: LedgerRpc): Ledger => ({
  balance: async (orgId) => Number(await called(db, 'org_credit_balance', { _org_id: orgId })) || 0,
  debit: async (orgId, credits, requestId) => Number(await called(db, 'debit_credits', { _org_id: orgId, _amount: credits, _request_id: requestId })) || 0,
  grantCheckout: async (orgId, credits, checkoutId) => (await called(db, 'grant_checkout_credits', { _org_id: orgId, _credits: credits, _checkout_id: checkoutId })) === true
});
