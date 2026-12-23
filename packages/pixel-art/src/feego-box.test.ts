import { describe, expect, it } from 'vitest';
import { BOX_COLORS, BOX_COLS, BOX_FPS, BOX_ROWS, boxCells, boxFrame } from './feego-box';

const EYE = BOX_COLORS.indexOf('#ffffff');

describe('boxCells', () => {
  it('fills one palette index per cell', () => {
    const cells = boxCells(2);

    expect(cells).toHaveLength(BOX_COLS * BOX_ROWS);
    expect(Math.max(...cells)).toBeLessThan(BOX_COLORS.length);
  });

  it('draws two white eyes', () => {
    const eyes = boxCells(0).filter((cell) => cell === EYE).length;

    expect(eyes).toBe(20);
  });

  it('closes the eyes to a line in a blink', () => {
    const blink = boxCells(4.2).filter((cell) => cell === EYE).length;

    expect(blink).toBe(4);
  });

  it('breathes: the head moves between frames', () => {
    expect(boxCells(0.5)).not.toEqual(boxCells(1.5));
  });

  it('shows the same picture for the same frame', () => {
    expect(boxCells(3)).toEqual(boxCells(3.04));
  });
});

describe('boxFrame', () => {
  it('steps at the box rate', () => {
    expect(boxFrame(1000)).toBeCloseTo(1, 5);
    expect(boxFrame(1000 / BOX_FPS + 1)).toBeCloseTo(1 / BOX_FPS, 5);
  });
});
