import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/subscription/store', () => ({ subscriptionStore: () => ({ ofOrg: async () => null }) }));

import { allowanceOf, PlanState, SANDBOX_ALLOWANCE, TrialMode } from './plan';

describe('the sandbox allowance of each plan', () => {
  it('names an allowance for every plan state', () => {
    expect(Object.keys(SANDBOX_ALLOWANCE).sort()).toEqual(Object.values(PlanState).sort());
  });

  it('keeps sandboxes for paid Cloud plans only', () => {
    const onPlan = Object.values(PlanState).filter((state) => SANDBOX_ALLOWANCE[state].onCloudPlan);

    expect(onPlan.sort()).toEqual([PlanState.Bypass, PlanState.CloudPaid, PlanState.TeamPaid]);
  });

  it('keeps the free sandbox allowance for a free team', () => {
    expect(SANDBOX_ALLOWANCE[PlanState.FreeTeam]).toEqual(SANDBOX_ALLOWANCE[PlanState.SoloFree]);
  });

  it('gives a paid Cloud plan more, and no wait for a new account', () => {
    const paid = SANDBOX_ALLOWANCE[PlanState.TeamPaid];
    const free = SANDBOX_ALLOWANCE[PlanState.SoloFree];

    expect(paid.skipsAccountAge).toBe(true);
    expect(paid.dailyHoursPerUser).toBeGreaterThan(free.dailyHoursPerUser);
    expect(paid.concurrentPerUser).toBeGreaterThan(free.concurrentPerUser);
    expect(paid.concurrentPerOrg).toBeGreaterThan(free.concurrentPerOrg);
  });

  describe('during the store trial', () => {
    it('opens one machine at a time for the whole team, with the account age wait kept', () => {
      const trial = allowanceOf(PlanState.SoloFree, TrialMode.On);

      expect(trial).toMatchObject({ concurrentPerUser: 1, concurrentPerOrg: 1, onCloudPlan: true, skipsAccountAge: false });
    });

    it('changes nothing outside the trial', () => {
      for (const state of Object.values(PlanState)) {
        expect(allowanceOf(state, TrialMode.Off)).toEqual(SANDBOX_ALLOWANCE[state]);
      }
    });

    it('never lowers a paid Cloud plan', () => {
      expect(allowanceOf(PlanState.TeamPaid, TrialMode.On)).toEqual(SANDBOX_ALLOWANCE[PlanState.TeamPaid]);
      expect(allowanceOf(PlanState.Bypass, TrialMode.On)).toEqual(SANDBOX_ALLOWANCE[PlanState.Bypass]);
    });
  });
});
