import { expect, it } from 'vitest';
import { Zooming, steppedZoom } from './canvas-labels';

it('keeps the label size through small zoom steps and is exact once the canvas rests', () => {
  const shown = steppedZoom(1);

  expect([1.05, 1.15, 1.25, 1.3].map((zoom) => shown(zoom, Zooming.Moving))).toEqual([1, 1, 1.25, 1.25]);
  expect(shown(1.3, Zooming.Settled)).toBe(1.3);
});
