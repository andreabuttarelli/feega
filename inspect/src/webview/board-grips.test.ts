import { describe, expect, it } from 'vitest';
import { Grip, GRIPS } from './board-drag';
import { CORNER_ONLY_BELOW_PX, gripsFor } from './board-grips';

describe('gripsFor', () => {
  it('gives all eight handles to an item wide enough', () => {
    expect(gripsFor(CORNER_ONLY_BELOW_PX)).toEqual(GRIPS);
  });

  it('gives only the four corners below that width', () => {
    expect(gripsFor(CORNER_ONLY_BELOW_PX - 1)).toEqual([Grip.NE, Grip.SE, Grip.SW, Grip.NW]);
  });
});
