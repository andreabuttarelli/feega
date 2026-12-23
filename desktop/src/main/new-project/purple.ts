import type { Look } from '../../../../packages/home-ui/src/new-project/model';

const HUE_FROM = 255;
const HUE_TO = 320;
const MIN_SATURATION = 0.2;
const MIN_LIGHTNESS = 0.08;
const MAX_LIGHTNESS = 0.92;
const ASKED = /purple|violet|lilac|lavender|plum|mauve|grape|indigo|viola|lavanda|porpora/i;

const hueOf = (hex: string): { hue: number; saturation: number; lightness: number } => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const spread = max - min;
  if (spread === 0) {
    return { hue: 0, saturation: 0, lightness };
  }
  const saturation = spread / (1 - Math.abs(2 * lightness - 1));
  const hue = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;

  return { hue: hue * 60, saturation, lightness };
};

const isPurple = (hex: string): boolean => {
  const { hue, saturation, lightness } = hueOf(hex);

  return hue >= HUE_FROM && hue <= HUE_TO && saturation >= MIN_SATURATION && lightness >= MIN_LIGHTNESS && lightness <= MAX_LIGHTNESS;
};

export const asksForPurple = (text: string): boolean => ASKED.test(text);

export const usesPurple = (look: Look): boolean => [look.palette.page, look.palette.surface, look.palette.accent, look.palette.spot].some(isPurple);
