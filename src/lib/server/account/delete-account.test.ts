import { describe, expect, it, vi } from 'vitest';
import { deleteAccountWith, DeletionOutcome, type AccountDeps, type Membership } from './delete-account';

const ME = 'me';
const WEB_PLAN_ID = 'sub_web';

type World = { members: Membership[]; webPlans: Record<string, string[]> };

function fakeDeps(world: World) {
  const cancelAtPeriodEnd = vi.fn(async () => {});
  const removePrefix = vi.fn(async () => {});
  const rpc = vi.fn(async () => ({ data: { status: 'deleted' }, error: null }));
  const select = (table: string) => ({
    eq: async (_column: string, value: string) => ({ data: world.members.filter((member) => member.user_id === value).map((member) => ({ org_id: member.org_id })), error: null }),
    in: async (_column: string, orgIds: string[]) => {
      if (table === 'orgs_members') {
        return { data: world.members.filter((member) => orgIds.includes(member.org_id)), error: null };
      }

      const ids = orgIds.flatMap((orgId) => world.webPlans[orgId] ?? []);

      return { data: table === 'billing_subscriptions' ? ids.map((id) => ({ id })) : [], error: null };
    }
  });
  const db = { from: (table: string) => ({ select: () => select(table) }), rpc } as unknown as AccountDeps['db'];

  return { deps: { db, removePrefix, cancelAtPeriodEnd } satisfies AccountDeps, cancelAtPeriodEnd, removePrefix, rpc };
}

const member = (org_id: string, user_id: string, role = 'member'): Membership => ({ org_id, user_id, role });

describe('deleting an account', () => {
  it('deletes a solo team with its web plan cancelled at period end and its files removed', async () => {
    const world = { members: [member('solo', ME, 'owner')], webPlans: { solo: [WEB_PLAN_ID] } };
    const { deps, cancelAtPeriodEnd, removePrefix } = fakeDeps(world);

    const result = await deleteAccountWith(deps, ME);

    expect(result).toEqual({ outcome: DeletionOutcome.Deleted, orgIds: ['solo'] });
    expect(cancelAtPeriodEnd).toHaveBeenCalledWith(WEB_PLAN_ID);
    expect(removePrefix).toHaveBeenCalledWith('canvas-assets', 'solo');
  });

  it('keeps a team with other members, with its web plan running, when another owner remains', async () => {
    const world = { members: [member('team', ME, 'owner'), member('team', 'other', 'owner')], webPlans: { team: [WEB_PLAN_ID] } };
    const { deps, cancelAtPeriodEnd, removePrefix } = fakeDeps(world);

    const result = await deleteAccountWith(deps, ME);

    expect(result).toEqual({ outcome: DeletionOutcome.Deleted, orgIds: [] });
    expect(cancelAtPeriodEnd).not.toHaveBeenCalled();
    expect(removePrefix).not.toHaveBeenCalledWith('canvas-assets', 'team');
  });

  it('asks for a new owner first when only members would be left', async () => {
    const world = { members: [member('team', ME, 'owner'), member('team', 'other')], webPlans: { team: [WEB_PLAN_ID] } };
    const { deps, cancelAtPeriodEnd, rpc } = fakeDeps(world);

    const result = await deleteAccountWith(deps, ME);

    expect(result).toEqual({ outcome: DeletionOutcome.TransferRequired, orgIds: ['team'] });
    expect(cancelAtPeriodEnd).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('never touches an Apple plan: only the person can cancel it in Apple subscriptions', async () => {
    const world = { members: [member('solo', ME, 'owner')], webPlans: {} };
    const { deps, cancelAtPeriodEnd } = fakeDeps(world);

    await deleteAccountWith(deps, ME);

    expect(cancelAtPeriodEnd).not.toHaveBeenCalled();
  });
});
