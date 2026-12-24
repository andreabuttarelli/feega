import { describe, expect, it } from 'vitest';
import { ENTITLEMENT_OF_PRICE } from '$lib/credit-plans';
import { allowanceOf, CreditsSwitch, PlanState, TIER_LADDER, TrialMode } from './plan';

const TIERS = [null, ENTITLEMENT_OF_PRICE[20], ENTITLEMENT_OF_PRICE[50], ENTITLEMENT_OF_PRICE[100]];

const HOURS = [12, 12, 18, 24];
const MACHINES = [2, 2, 3, 4];

describe('what each bought tier allows a person', () => {
  it.each(TIERS.map((tier, index) => ({ tier, hours: HOURS[index], machines: MACHINES[index] })))('tier %#: $hours hours a day, $machines machines', ({ tier, hours, machines }) => {
    const allowance = allowanceOf(PlanState.TeamPaid, TrialMode.Paid, CreditsSwitch.On, tier);

    expect(allowance.dailyHoursPerUser).toBe(hours);
    expect(allowance.concurrentPerUser).toBe(machines);
    expect(allowance.concurrentPerOrg).toBeGreaterThanOrEqual(machines);
  });

  it.each([PlanState.SoloFree, PlanState.FreeTeam, PlanState.TeamUnpaid])('a bought tier never opens %s without credits', (state) => {
    const base = allowanceOf(state, TrialMode.Off, CreditsSwitch.On);

    expect(allowanceOf(state, TrialMode.Off, CreditsSwitch.On, ENTITLEMENT_OF_PRICE[100])).toEqual(base);
  });

  it('the ladder says the price, the credits and the store product of every step', () => {
    expect(TIER_LADDER.map((step) => [step.priceEur, step.credits, step.creditHours, step.storeProduct])).toEqual([
      [20, 2000, 100, 'app.feega.mobile.credits.s.monthly'],
      [50, 5000, 250, 'app.feega.mobile.credits.m.monthly'],
      [100, 10000, 500, 'app.feega.mobile.credits.l.monthly']
    ]);
  });

  it('keeps the free try as it is', () => {
    expect(allowanceOf(PlanState.FreeTeam, TrialMode.On, CreditsSwitch.On, null).dailyHoursPerUser).toBe(8);
  });

  it('the ladder climbs one step at a time and ends at 24 hours and 4 machines', () => {
    expect(TIER_LADDER.map((step) => [step.allowance.dailyHoursPerUser, step.allowance.concurrentPerUser])).toEqual([[12, 2], [18, 3], [24, 4]]);
  });
});
