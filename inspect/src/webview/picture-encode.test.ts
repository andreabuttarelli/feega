import { describe, expect, it } from 'vitest';
import { cropOf, signatureOf, sharpEnough, PICTURE_WIDTH } from './picture-encode';

describe('cropOf', () => {
  it('takes the top of a tall page at 16:10', () => {
    expect(cropOf(1440, 6000, 'page')).toEqual({ sx: 0, sy: 0, sw: 1440, sh: 900 });
  });

  it('centres a board that is wider than 16:10', () => {
    expect(cropOf(3200, 1000, 'board')).toEqual({ sx: 800, sy: 0, sw: 1600, sh: 1000 });
  });

  it('centres a board that is taller than 16:10', () => {
    expect(cropOf(1000, 1600, 'board')).toEqual({ sx: 0, sy: 487.5, sw: 1000, sh: 625 });
  });

  it('keeps a short page whole width and as much height as it has', () => {
    expect(cropOf(1440, 400, 'page')).toEqual({ sx: 0, sy: 0, sw: 640, sh: 400 });
  });
});

describe('signatureOf', () => {
  const flat = (value: number) => new Uint8ClampedArray(16 * 10 * 4).fill(value);

  it('is the same for a picture that barely changed', () => {
    const a = flat(100);
    const b = flat(101);

    expect(signatureOf(a)).toBe(signatureOf(b));
  });

  it('differs when the picture really changed', () => {
    expect(signatureOf(flat(20))).not.toBe(signatureOf(flat(200)));
  });
});

describe('sharpEnough', () => {
  it('refuses a source narrower than the output', () => {
    expect(sharpEnough(PICTURE_WIDTH - 1)).toBe(false);
  });

  it('takes a source as wide as the output or wider', () => {
    expect(sharpEnough(PICTURE_WIDTH)).toBe(true);
    expect(sharpEnough(1440)).toBe(true);
  });
});
