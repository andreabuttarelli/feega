import { describe, expect, it } from 'vitest';
import { Hold, LOW_BATTERY_PERCENT, holdFor, type Demand } from './hold-policy';

const demand = (over: Partial<Demand> = {}): Demand => ({ turns: 0, keepAwake: true, reachable: false, phonePaired: false, ...over });
const PLUGGED = { onBattery: false, percent: 100 };
const BATTERY = { onBattery: true, percent: 80 };

describe('holdFor', () => {
  it('holds while an agent is in a turn', () => {
    expect(holdFor(demand({ turns: 1 }), PLUGGED)).toBe(Hold.Turn);
    expect(holdFor(demand({ turns: 1 }), BATTERY)).toBe(Hold.Turn);
  });

  it('holds nothing when no turn runs and no phone is wanted', () => {
    expect(holdFor(demand(), PLUGGED)).toBeNull();
  });

  it('holds nothing when the turn switch is off', () => {
    expect(holdFor(demand({ turns: 2, keepAwake: false }), PLUGGED)).toBeNull();
  });

  it('keeps the computer reachable only when paired and plugged in', () => {
    expect(holdFor(demand({ reachable: true, phonePaired: true }), PLUGGED)).toBe(Hold.Reachable);
    expect(holdFor(demand({ reachable: true, phonePaired: true }), BATTERY)).toBeNull();
    expect(holdFor(demand({ reachable: true, phonePaired: false }), PLUGGED)).toBeNull();
    expect(holdFor(demand({ reachable: false, phonePaired: true }), PLUGGED)).toBeNull();
  });

  it('prefers the turn reason over reachable', () => {
    expect(holdFor(demand({ turns: 1, reachable: true, phonePaired: true }), PLUGGED)).toBe(Hold.Turn);
  });

  it('holds nothing on battery under the low mark', () => {
    expect(holdFor(demand({ turns: 3 }), { onBattery: true, percent: LOW_BATTERY_PERCENT - 1 })).toBeNull();
    expect(holdFor(demand({ turns: 3 }), { onBattery: true, percent: LOW_BATTERY_PERCENT })).toBe(Hold.Turn);
  });

  it('ignores a low percent while plugged in', () => {
    expect(holdFor(demand({ turns: 1 }), { onBattery: false, percent: 5 })).toBe(Hold.Turn);
  });

  it('treats an unknown percent on battery as enough', () => {
    expect(holdFor(demand({ turns: 1 }), { onBattery: true, percent: null })).toBe(Hold.Turn);
  });
});
