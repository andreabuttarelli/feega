import { describe, expect, it } from 'vitest';
import { drawingCss, withDrawingCss } from './diagram-config';
import { STATES, STATE_LOOKS } from './diagram-states';

describe('the look of a drawing', () => {
  it('gives every state its colour and a second sign', () => {
    const css = drawingCss();

    for (const state of STATES) {
      expect(css).toContain(`.node.${state} rect`);
    }
    const signs = new Set(STATES.map((state) => `${STATE_LOOKS[state].dash}/${STATE_LOOKS[state].width}`));
    expect(signs.size).toBe(STATES.length);
  });

  it('never uses purple', () => {
    for (const { stroke, fill } of Object.values(STATE_LOOKS)) {
      for (const colour of [stroke, fill]) {
        const [r, g, b] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
        expect(b > r && b > g && r > g + 20).toBe(false);
      }
    }
  });

  it('puts its css inside the drawing so a copied picture keeps it', () => {
    expect(withDrawingCss('<svg viewBox="0 0 1 1"><g/></svg>')).toMatch(/^<svg viewBox="0 0 1 1"><style>[^<]*\.node\.todo/);
  });
});
