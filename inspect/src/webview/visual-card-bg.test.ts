import { describe, expect, it } from 'vitest';
import { CARD_BACKGROUND, contrast } from './visual-card-bg';

const WHITE = '#ffffff';
const BLACK = '#000000';
const LEGIBLE = 4;

describe('the Visual card background', () => {
  it('keeps white text legible', () => {
    expect(contrast(WHITE, CARD_BACKGROUND)).toBeGreaterThanOrEqual(LEGIBLE);
  });

  it('keeps black text legible', () => {
    expect(contrast(BLACK, CARD_BACKGROUND)).toBeGreaterThanOrEqual(LEGIBLE);
  });
});
