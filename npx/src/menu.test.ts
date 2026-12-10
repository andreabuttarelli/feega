import { describe, expect, it } from 'vitest';
import { Key, frameOf, menuStep, type MenuState } from './menu';

const start: MenuState = { index: 0, count: 3, done: false };

describe('the arrow-key menu', () => {
  it('moves down and up', () => {
    expect(menuStep(start, Key.Down).index).toBe(1);
    expect(menuStep({ ...start, index: 2 }, Key.Up).index).toBe(1);
  });

  it('wraps at both ends', () => {
    expect(menuStep(start, Key.Up).index).toBe(2);
    expect(menuStep({ ...start, index: 2 }, Key.Down).index).toBe(0);
  });

  it('takes the highlighted line on Enter', () => {
    expect(menuStep({ ...start, index: 1 }, Key.Enter)).toEqual({ index: 1, count: 3, done: true });
  });

  it('waits on any other key', () => {
    expect(menuStep(start, Key.Other)).toEqual(start);
  });

  it('draws the header and a marker on the highlighted line', () => {
    expect(frameOf({ header: 'Found 2 projects', options: ['A', 'B'] }, 1)).toBe('Found 2 projects\n  A\n❯ B');
  });
});
