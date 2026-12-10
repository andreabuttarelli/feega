import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ memberships: vi.fn(), plan: vi.fn() }));

vi.mock('$lib/server/repos/orgs', () => ({ listMemberships: mocks.memberships }));
vi.mock('./plan', async (original) => ({ ...(await original<typeof import('./plan')>()), planOf: mocks.plan }));

import { clientPreviewAllowed } from './entry';
import { PlanState } from './plan';

const db = {} as never;
const member = (role: string) => [{ org: { id: 'org-1', name: 'Org', slug: 'org' }, role }];

beforeEach(() => {
  mocks.memberships.mockReset();
  mocks.plan.mockReset();
});

describe('clientPreviewAllowed', () => {
  it.each([
    [PlanState.TeamPaid, true],
    [PlanState.Bypass, true],
    [PlanState.SoloFree, false],
    [PlanState.TeamUnpaid, false]
  ])('on %s is %s', async (state, expected) => {
    mocks.memberships.mockResolvedValue(member('owner'));
    mocks.plan.mockResolvedValue({ state, editors: 2, seats: 2 });

    expect(await clientPreviewAllowed(db, 'u1', null)).toBe(expected);
  });

  it('is false for someone with no org', async () => {
    mocks.memberships.mockResolvedValue([]);

    expect(await clientPreviewAllowed(db, 'u1', null)).toBe(false);
    expect(mocks.plan).not.toHaveBeenCalled();
  });
});
