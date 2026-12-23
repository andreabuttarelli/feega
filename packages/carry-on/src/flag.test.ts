import { describe, expect, it } from 'vitest';
import { carryOnEnabled } from './flag';

describe('the carry-on flag', () => {
  it('is off unless the owner turned it on', () => {
    expect(carryOnEnabled({})).toBe(false);
    expect(carryOnEnabled({ CARRY_ON: '' })).toBe(false);
    expect(carryOnEnabled({ CARRY_ON: '0' })).toBe(false);
    expect(carryOnEnabled({ CARRY_ON: 'true' })).toBe(false);
  });

  it('is on with the value 1', () => {
    expect(carryOnEnabled({ CARRY_ON: '1' })).toBe(true);
  });
});
