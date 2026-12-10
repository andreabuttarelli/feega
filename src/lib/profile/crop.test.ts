import { describe, expect, it } from 'vitest';
import { AVATAR_EDGE_PX, cropBoxOf } from './crop';

describe('cropBoxOf', () => {
  it('takes the centre square of a landscape picture', () => {
    expect(cropBoxOf({ width: 400, height: 200 })).toEqual({ x: 100, y: 0, side: 200 });
  });

  it('takes the centre square of a portrait picture', () => {
    expect(cropBoxOf({ width: 200, height: 500 })).toEqual({ x: 0, y: 150, side: 200 });
  });

  it('keeps a square picture whole', () => {
    expect(cropBoxOf({ width: 300, height: 300 })).toEqual({ x: 0, y: 0, side: 300 });
  });
});

describe('AVATAR_EDGE_PX', () => {
  it('is small enough to fit the upload cap as a webp', () => {
    expect(AVATAR_EDGE_PX).toBeLessThanOrEqual(512);
  });
});
