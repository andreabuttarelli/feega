import { describe, expect, it } from 'vitest';
import { CarryReady } from '$lib/projects/card';
import { PlanState } from '$lib/server/cloud/plan';
import { carryReadyFor } from './carry-ready';

describe('carryReadyFor', () => {
  it.each([
    [PlanState.SoloFree, CarryReady.NeedsPro],
    [PlanState.FreeTeam, CarryReady.NeedsPro],
    [PlanState.TeamUnpaid, CarryReady.NeedsPro],
    [PlanState.TeamPaid, CarryReady.Here],
    [PlanState.Bypass, CarryReady.Here]
  ])('on %s the carried work is %s', (state, ready) => {
    expect(carryReadyFor(state)).toBe(ready);
  });
});
