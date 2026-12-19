export const CARD_BACKGROUND = '#777777';

const CHANNELS = 3;
const HEX_RADIX = 16;
const LINEAR_CUTOFF = 0.03928;

function linear(channel: number): number {
  const unit = channel / 255;

  return unit <= LINEAR_CUTOFF ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = Array.from({ length: CHANNELS }, (_, i) => linear(parseInt(hex.slice(1 + i * 2, 3 + i * 2), HEX_RADIX)));

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
}
