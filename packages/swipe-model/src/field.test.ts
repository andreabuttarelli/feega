import { describe, expect, it } from 'vitest';
import { contrastOf, over } from './contrast';
import { AgentFill, PANEL, TEXT_ON_PANEL, fieldCells, fieldColors } from './field';

const hueOf = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0) {
    return 0;
  }
  const sector = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;

  return sector * 60;
};

const PURPLE_FROM = 255;
const PURPLE_TO = 335;
const FILLS = [AgentFill.Orange, AgentFill.Blue];

describe('fieldCells', () => {
  it('is the same picture for the same input', () => {
    const one = fieldCells({ cols: 20, rows: 30, fill: AgentFill.Orange, phase: 0.2 });
    const two = fieldCells({ cols: 20, rows: 30, fill: AgentFill.Orange, phase: 0.2 });

    expect(Array.from(one)).toEqual(Array.from(two));
  });

  it('only uses colours of the palette', () => {
    FILLS.forEach((fill) => {
      const cells = fieldCells({ cols: 24, rows: 40, fill, phase: 0.7 });

      expect(Math.max(...cells)).toBeLessThan(fieldColors(fill).length);
    });
  });

  it('moves a little when the phase moves', () => {
    const one = fieldCells({ cols: 24, rows: 40, fill: AgentFill.Blue, phase: 0 });
    const two = fieldCells({ cols: 24, rows: 40, fill: AgentFill.Blue, phase: 0.5 });

    expect(Array.from(one)).not.toEqual(Array.from(two));
  });
});

describe('fieldColors', () => {
  it('never uses purple', () => {
    FILLS.forEach((fill) => {
      fieldColors(fill)
        .filter((hex) => hueOf(hex) > 0 && hex !== '#0a0a0a')
        .forEach((hex) => {
          const hue = hueOf(hex);

          expect(hue < PURPLE_FROM || hue > PURPLE_TO).toBe(true);
        });
    });
  });

  it('keeps text readable on the panel over the brightest colour', () => {
    FILLS.forEach((fill) => {
      const brightest = fieldColors(fill).at(-1) as string;
      const ground = over(PANEL, brightest);

      TEXT_ON_PANEL.forEach((text) => expect(contrastOf(text, ground)).toBeGreaterThanOrEqual(4.5));
    });
  });
});
