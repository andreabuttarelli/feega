import { describe, expect, it, vi } from 'vitest';
import { ledgerOf } from './ledger';

const rpcReturning = (data: unknown, error: { message: string } | null = null) => vi.fn().mockResolvedValue({ data, error });

describe('ledger', () => {
  it('reads the balance of an org', async () => {
    const rpc = rpcReturning(250);

    expect(await ledgerOf({ rpc }).balance('org-1')).toBe(250);
    expect(rpc).toHaveBeenCalledWith('org_credit_balance', { _org_id: 'org-1' });
  });

  it('debits through the atomic function with the request id', async () => {
    const rpc = rpcReturning(40);

    expect(await ledgerOf({ rpc }).debit('org-1', 40, 'req-1')).toBe(40);
    expect(rpc).toHaveBeenCalledWith('debit_credits', { _org_id: 'org-1', _amount: 40, _request_id: 'req-1' });
  });

  it('grants a paid checkout once through its own function', async () => {
    const rpc = rpcReturning(true);

    expect(await ledgerOf({ rpc }).grantCheckout('org-1', 1000, 'cs_1')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('grant_checkout_credits', { _org_id: 'org-1', _credits: 1000, _checkout_id: 'cs_1' });
  });

  it('fails loudly when the database refuses', async () => {
    const rpc = rpcReturning(null, { message: 'boom' });

    await expect(ledgerOf({ rpc }).debit('org-1', 1, 'req-1')).rejects.toThrow('debit_credits: boom');
  });
});
