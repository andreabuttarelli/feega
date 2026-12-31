import { describe, expect, it } from 'vitest';
import { ENTITLEMENT_OF_PRICE } from '$lib/credit-plans';
import { peopleLimitOf } from './people-limit';
import { PlanState } from './plan';

describe('how many collaborators fit in one project at once', () => {
  it.each([[20, 3], [50, 5], [100, 10]])('the %i plan holds %i', (price, people) => {
    expect(peopleLimitOf(PlanState.CloudPaid, ENTITLEMENT_OF_PRICE[price])).toBe(people);
  });

  it('gives a free team no more than the smallest plan', () => {
    expect(peopleLimitOf(PlanState.FreeTeam, null)).toBe(3);
  });

  it('keeps ten for teams that still pay the old seat plan', () => {
    expect(peopleLimitOf(PlanState.TeamPaid, null)).toBe(10);
    expect(peopleLimitOf(PlanState.TeamPaid, ENTITLEMENT_OF_PRICE[20])).toBe(10);
  });
});
