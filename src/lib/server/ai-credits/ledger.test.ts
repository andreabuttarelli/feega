import { describe, expect, it, vi } from 'vitest';
import { Reserve, ledgerOf, type Hold } from './ledger';

const rpcReturning = (data: unknown, error: { message: string } | null = null) => vi.fn().mockResolvedValue({ data, error });

const HOLD: Hold = { orgId: 'org-1', userId: 'user-1', requestId: 'req-1', model: 'claude-sonnet-5-6', credits: 40, limits: { orgMinute: 1, orgDay: 2, userMinute: 3, userDay: 4 } };

describe('ledger', () => {
  it('reads the balance of an org', async () => {
    const rpc = rpcReturning(250);

    expect(await ledgerOf({ rpc }).balance('org-1')).toBe(250);
    expect(rpc).toHaveBeenCalledWith('org_credit_balance', { _org_id: 'org-1' });
  });

  it('reserves with the limits and answers the outcome row', async () => {
    const rpc = rpcReturning([{ outcome: 'org_minute', reserved: 0 }]);

    expect(await ledgerOf({ rpc }).reserve(HOLD)).toBe(Reserve.OrgMinute);
    expect(rpc).toHaveBeenCalledWith('reserve_ai_credits', { _org_id: 'org-1', _user_id: 'user-1', _request_id: 'req-1', _model: 'claude-sonnet-5-6', _reserve: 40, _org_per_minute: 1, _org_per_day: 2, _user_per_minute: 3, _user_per_day: 4 });
  });

  it('settles a request in millicredits and says how many credits left the balance', async () => {
    const rpc = rpcReturning(7);

    expect(await ledgerOf({ rpc }).settle('req-1', 7400)).toBe(7);
    expect(rpc).toHaveBeenCalledWith('settle_ai_credits', { _request_id: 'req-1', _millicredits: 7400 });
  });

  it('marks a request forwarded and releases one that failed', async () => {
    const rpc = rpcReturning(true);
    const ledger = ledgerOf({ rpc });

    await ledger.markForwarded('req-1');
    await ledger.release('req-1');

    expect(rpc).toHaveBeenNthCalledWith(1, 'mark_ai_forwarded', { _request_id: 'req-1' });
    expect(rpc).toHaveBeenNthCalledWith(2, 'release_ai_credits', { _request_id: 'req-1' });
  });

  it('closes the stale holds and reports both counts', async () => {
    const rpc = rpcReturning([{ settled: 2, released: 1, unbilled_millicredits: 7500 }]);

    expect(await ledgerOf({ rpc }).closeStale(30)).toEqual({ settled: 2, released: 1, unbilledMillicredits: 7500 });
    expect(rpc).toHaveBeenCalledWith('close_stale_ai_holds', { _older_than: '30 minutes' });
  });

  it('grants a paid checkout once through its own function', async () => {
    const rpc = rpcReturning(true);

    expect(await ledgerOf({ rpc }).grantCheckout('org-1', 1000, 'cs_1')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('grant_checkout_credits', { _org_id: 'org-1', _credits: 1000, _checkout_id: 'cs_1' });
  });

  it('fails loudly when the database refuses', async () => {
    const rpc = rpcReturning(null, { message: 'boom' });

    await expect(ledgerOf({ rpc }).settle('req-1', 1)).rejects.toThrow('settle_ai_credits: boom');
  });
});
