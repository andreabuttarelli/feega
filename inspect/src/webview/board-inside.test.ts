import { describe, expect, it } from 'vitest';
import { exportScaleFit } from './board-inside';

describe('frame export size', () => {
  it('asks for twice the pixels at 2x', () => {
    expect(exportScaleFit({ w: 1080, h: 1350 }, 2)).toEqual({ width: 2160, height: 2700 });
  });

  it('keeps the frame size at 1x', () => {
    expect(exportScaleFit({ w: 1200, h: 630 }, 1)).toEqual({ width: 1200, height: 630 });
  });
});
