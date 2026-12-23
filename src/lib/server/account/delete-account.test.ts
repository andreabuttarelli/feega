import { describe, expect, it, vi } from 'vitest';
import { viewDb } from '$lib/server/testing/view-db';
import { CancelResult, DeletionOutcome, deleteAccountWith } from './delete-account';

const USER = 'user-1';
const ORG = 'org-1';

const tables = () => ({
  orgs_members: [{ org_id: ORG, user_id: USER, role: 'owner' }],
  billing_subscriptions: [{ org_id: ORG, id: 'sub_pro' }],
  billing_addon_subscriptions: [{ org_id: ORG, id: 'sub_credits', kind: 'ai_credits' }]
});

const run = async (data: ReturnType<typeof tables>) => {
  const cancelAtPeriodEnd = vi.fn(async (_id: string) => CancelResult.Cancelled);
  const db = viewDb(data, () => ({ data: { status: 'deleted' }, error: null }));
  const result = await deleteAccountWith({ db, removePrefix: async () => undefined, cancelAtPeriodEnd, resumePlan: async () => undefined }, USER);

  return { result, cancelled: cancelAtPeriodEnd.mock.calls.map(([id]) => id) };
};

describe('deleting an account', () => {
  it('stops Pro and the credits subscription of the team it deletes, so nothing keeps charging', async () => {
    const { result, cancelled } = await run(tables());

    expect(result.outcome).toBe(DeletionOutcome.Deleted);
    expect(cancelled.sort()).toEqual(['sub_credits', 'sub_pro']);
  });

  it('stops a credits subscription held by a team that never had Pro', async () => {
    const { cancelled } = await run({ ...tables(), billing_subscriptions: [] });

    expect(cancelled).toEqual(['sub_credits']);
  });

  it('leaves alone the subscriptions of a team it does not delete', async () => {
    const data = tables();
    data.orgs_members.push({ org_id: ORG, user_id: 'user-2', role: 'owner' });

    const { cancelled } = await run(data);

    expect(cancelled).toEqual([]);
  });

  it('deletes the stored private copies of the team it deletes', async () => {
    const removed: string[] = [];
    const db = viewDb(tables(), () => ({ data: { status: 'deleted' }, error: null }));

    await deleteAccountWith({ db, removePrefix: async (bucket, prefix) => void removed.push(`${bucket}/${prefix}`), cancelAtPeriodEnd: async () => CancelResult.Cancelled, resumePlan: async () => undefined }, USER);

    expect(removed).toContain(`cloud-work-archives/${ORG}`);
  });

  it('keeps the private copies of a team it does not delete', async () => {
    const removed: string[] = [];
    const data = tables();
    data.orgs_members.push({ org_id: ORG, user_id: 'user-2', role: 'owner' });
    const db = viewDb(data, () => ({ data: { status: 'deleted' }, error: null }));

    await deleteAccountWith({ db, removePrefix: async (bucket, prefix) => void removed.push(`${bucket}/${prefix}`), cancelAtPeriodEnd: async () => CancelResult.Cancelled, resumePlan: async () => undefined }, USER);

    expect(removed).not.toContain(`cloud-work-archives/${ORG}`);
  });
});
