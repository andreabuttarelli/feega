import { describe, expect, it } from 'vitest';
import { PANEL_FROM, panelWanted } from './layout';

describe('panelWanted', () => {
  it.each([
    [390, false],
    [699, false],
    [PANEL_FROM, true],
    [820, true],
    [1376, true]
  ])('a %i wide window shows the panel: %s', (width, shown) => {
    expect(panelWanted(width)).toBe(shown);
  });

  it('follows a window that is resized across the line', () => {
    expect([1032, 390, 1032].map(panelWanted)).toEqual([true, false, true]);
  });
});
