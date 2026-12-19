import { describe, expect, it } from 'vitest';
import { shiftOf } from './centred';

const VIEWPORT = 1000;

describe('keeping a centred bubble inside the window', () => {
  it('does not move one that already fits', () => {
    expect(shiftOf({ left: 400, right: 600 }, VIEWPORT)).toBe(0);
  });

  it('moves one that sticks out on the left, by the overflow plus the margin', () => {
    expect(shiftOf({ left: -50, right: 150 }, VIEWPORT)).toBe(58);
  });

  it('moves one that sticks out on the right', () => {
    expect(shiftOf({ left: 850, right: 1050 }, VIEWPORT)).toBe(-58);
  });
});
