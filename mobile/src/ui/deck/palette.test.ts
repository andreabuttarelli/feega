import { describe, expect, it } from 'vitest';
import { PANEL, TEXT_ON_PANEL, contrastOf, isPurplish, over } from '../../../../packages/swipe-model/src';
import { FACE_COLORS } from '../../../../packages/faces/src';
import { paletteFor } from './palette';

describe('the field of every project face', () => {
  FACE_COLORS.forEach((_, color) => {
    const palette = paletteFor({ shape: 0, color, face: 0, seed: 0 });

    it(`never goes purple (colour ${color})`, () => {
      expect(palette.some(isPurplish)).toBe(false);
    });

    it(`keeps text readable on the panel over its brightest colour (colour ${color})`, () => {
      const ground = over(PANEL, palette.at(-1) as string);

      TEXT_ON_PANEL.forEach((text) => expect(contrastOf(text, ground)).toBeGreaterThanOrEqual(4.5));
    });
  });
});
