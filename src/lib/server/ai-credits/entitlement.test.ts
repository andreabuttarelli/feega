import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ planOf: vi.fn() }));

vi.mock('$lib/server/cloud/plan', async (original) => ({ ...(await original<typeof import('$lib/server/cloud/plan')>()), planOf: mocks.planOf }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/stripe', () => ({ cloudSeatCount: vi.fn() }));

import type { SupabaseClient } from '@supabase/supabase-js';
import { PlanState } from '$lib/server/cloud/plan';
import { planEntitlement } from './entitlement';

const db = {} as SupabaseClient;

beforeEach(() => mocks.planOf.mockReset());

describe('planEntitlement', () => {
  it.each([PlanState.SoloFree, PlanState.FreeTeam, PlanState.TeamUnpaid])('gives %s no key', async (state) => {
    mocks.planOf.mockResolvedValue({ state, editors: 3, seats: 0 });

    expect(await planEntitlement(db).of('org-1')).toBeNull();
  });

  it('gives a paid team its seats', async () => {
    mocks.planOf.mockResolvedValue({ state: PlanState.TeamPaid, editors: 4, seats: 4 });

    expect(await planEntitlement(db).of('org-1')).toEqual({ seats: 4 });
  });

  it('gives an allowlisted org one seat without reading its infinite count', async () => {
    mocks.planOf.mockResolvedValue({ state: PlanState.Bypass, editors: 1, seats: 0 });

    expect(await planEntitlement(db).of('org-1')).toEqual({ seats: 1 });
  });
});
