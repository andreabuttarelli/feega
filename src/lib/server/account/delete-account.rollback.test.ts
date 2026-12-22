import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CancelResult, DeletionOutcome, deleteAccountWith, type AccountDeps } from './delete-account';

const USER = 'user-1';
const ORG = 'org-1';
const SUBSCRIPTIONS = ['sub-a', 'sub-b'];

type Rpc = { data: unknown; error: { message: string } | null };

function fakeDb(rpc: Rpc): SupabaseClient {
  const table = (name: string) => ({
    select: () => ({
      eq: () => Promise.resolve({ data: [{ org_id: ORG }], error: null }),
      in: () =>
        Promise.resolve({
          data: name === 'orgs_members' ? [{ org_id: ORG, user_id: USER, role: 'owner' }] : SUBSCRIPTIONS.map((id) => ({ id })),
          error: null
        })
    })
  });
  return { from: table, rpc: () => Promise.resolve(rpc) } as unknown as SupabaseClient;
}

function deps(rpc: Rpc, over: Partial<AccountDeps> = {}): AccountDeps {
  return {
    db: fakeDb(rpc),
    removePrefix: vi.fn().mockResolvedValue(undefined),
    cancelAtPeriodEnd: vi.fn().mockResolvedValue(CancelResult.Cancelled),
    resumePlan: vi.fn().mockResolvedValue(undefined),
    ...over
  };
}

const DELETED: Rpc = { data: { status: 'deleted' }, error: null };
const FAILED: Rpc = { data: null, error: { message: 'boom' } };

describe('account deletion keeps plan and account together', () => {
  it('leaves the plans cancelled when the account is deleted', async () => {
    const d = deps(DELETED);

    const result = await deleteAccountWith(d, USER);

    expect(result.outcome).toBe(DeletionOutcome.Deleted);
    expect(d.resumePlan).not.toHaveBeenCalled();
  });

  it('resumes the plans it cancelled when the delete fails', async () => {
    const d = deps(FAILED);

    await expect(deleteAccountWith(d, USER)).rejects.toThrow('boom');

    expect(d.resumePlan).toHaveBeenCalledWith('sub-a');
    expect(d.resumePlan).toHaveBeenCalledWith('sub-b');
  });

  it('resumes the first plan when cancelling the second fails', async () => {
    const cancelAtPeriodEnd = vi.fn().mockResolvedValueOnce(CancelResult.Cancelled).mockRejectedValueOnce(new Error('stripe down'));
    const d = deps(DELETED, { cancelAtPeriodEnd });

    await expect(deleteAccountWith(d, USER)).rejects.toThrow('stripe down');

    expect(d.resumePlan).toHaveBeenCalledTimes(1);
    expect(d.resumePlan).toHaveBeenCalledWith('sub-a');
  });

  it('does not resume a plan that was already cancelled before', async () => {
    const d = deps(FAILED, { cancelAtPeriodEnd: vi.fn().mockResolvedValue(CancelResult.AlreadyCancelled) });

    await expect(deleteAccountWith(d, USER)).rejects.toThrow('boom');

    expect(d.resumePlan).not.toHaveBeenCalled();
  });

  it('still reports the delete failure when resuming a plan fails', async () => {
    const d = deps(FAILED, { resumePlan: vi.fn().mockRejectedValue(new Error('resume failed')) });

    await expect(deleteAccountWith(d, USER)).rejects.toThrow('boom');
  });

  it('can be retried after a failed delete', async () => {
    const failing = deps(FAILED);
    await expect(deleteAccountWith(failing, USER)).rejects.toThrow('boom');

    const retry = deps(DELETED);
    const result = await deleteAccountWith(retry, USER);

    expect(result.outcome).toBe(DeletionOutcome.Deleted);
    expect(retry.cancelAtPeriodEnd).toHaveBeenCalledTimes(SUBSCRIPTIONS.length);
  });
});
