import { describe, expect, it } from 'vitest';
import { panned, zoomed } from './diagram-view';

describe('zoom and pan of an enlarged diagram', () => {
  it('keeps the point under the pointer still while zooming', () => {
    const view = zoomed({ x: 10, y: 20, scale: 1 }, 2, { x: 110, y: 120 });

    expect(view).toEqual({ scale: 2, x: -90, y: -80 });
  });

  it('never zooms past its limits', () => {
    expect(zoomed({ x: 0, y: 0, scale: 7 }, 10, { x: 0, y: 0 }).scale).toBe(8);
    expect(zoomed({ x: 0, y: 0, scale: 0.2 }, 0.01, { x: 0, y: 0 }).scale).toBe(0.1);
  });

  it('moves with the drag', () => {
    expect(panned({ x: 1, y: 2, scale: 3 }, 4, 5)).toEqual({ x: 5, y: 7, scale: 3 });
  });
});
