import { describe, expect, it } from 'vitest';
import { color, prose } from './theme';

const AA = 4.5;

const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16) / 255));

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (ink: string, ground: string) => {
  const [dark, light] = [luminance(ink), luminance(ground)].sort((a, b) => a - b);

  return (light + 0.05) / (dark + 0.05);
};

const INKS = ['bright', 'text', 'text2', 'text3', 'statusInk', 'errorInk', 'warnInk'] as const;
const GROUNDS = ['panel', 'dialog', 'card', 'input', 'tile'] as const;
const STRONG_INKS = ['bright', 'text', 'text2'] as const;

describe('contrast', () => {
  it.each(INKS.flatMap((ink) => GROUNDS.map((ground) => [ink, ground] as const)))('%s reads on %s', (ink, ground) => {
    expect(contrast(color[ink], color[ground])).toBeGreaterThanOrEqual(AA);
  });

  it.each(STRONG_INKS)('%s reads on a control', (ink) => {
    expect(contrast(color[ink], color.inputHover)).toBeGreaterThanOrEqual(AA);
  });
});

describe('prose', () => {
  it('body text breathes: line height is 1.4 times the size', () => {
    expect(prose(14)).toEqual({ fontSize: 14, lineHeight: 20 });
    expect(prose(12)).toEqual({ fontSize: 12, lineHeight: 17 });
  });
});
