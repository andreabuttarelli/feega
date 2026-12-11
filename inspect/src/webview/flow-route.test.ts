import { describe, expect, it } from 'vitest';
import { clearRow, roundedPath } from './flow-route';

describe('roundedPath', () => {
  it('rounds each corner with a curve that stops short of it', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 10)).toBe('M 0 0 H 90 Q 100 0 100 10 V 100');
  });

  it('shrinks the radius to half of the shorter side', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 6 }], 10)).toBe('M 0 0 H 97 Q 100 0 100 3 V 6');
  });

  it('drops repeated and collinear points', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }], 10)).toBe('M 0 0 H 100');
  });
});

describe('clearRow', () => {
  const card = (y: number, h: number) => ({ x: 0, y, w: 10, h });

  it('keeps the wanted height when no card is there', () => {
    expect(clearRow([card(500, 100)], 100, 20)).toBe(100);
  });

  it('moves to the nearest edge of the cards in the way, with a margin', () => {
    expect(clearRow([card(0, 800)], 400, 20)).toBe(-20);
    expect(clearRow([card(0, 800)], 700, 20)).toBe(820);
  });

  it('skips a gap too tight between two cards', () => {
    expect(clearRow([card(0, 800), card(810, 800)], 400, 20)).toBe(-20);
  });
});
