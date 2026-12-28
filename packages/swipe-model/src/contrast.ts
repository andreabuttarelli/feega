const CHANNELS = [1, 3, 5];
const BYTE = 255;
const LINEAR_KNEE = 0.03928;
const LUMA = [0.2126, 0.7152, 0.0722];
const GLARE = 0.05;

export type Veil = { hex: string; alpha: number };

const channelsOf = (hex: string): number[] => CHANNELS.map((at) => parseInt(hex.slice(at, at + 2), 16));

const linear = (byte: number): number => {
  const value = byte / BYTE;

  return value <= LINEAR_KNEE ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
};

const luminanceOf = (hex: string): number => channelsOf(hex).reduce((sum, byte, at) => sum + linear(byte) * LUMA[at], 0);

export function contrastOf(first: string, second: string): number {
  const [light, dark] = [luminanceOf(first), luminanceOf(second)].sort((a, b) => b - a);

  return (light + GLARE) / (dark + GLARE);
}

export function over(veil: Veil, ground: string): string {
  const below = channelsOf(ground);
  const mixed = channelsOf(veil.hex).map((byte, at) => Math.round(byte * veil.alpha + below[at] * (1 - veil.alpha)));

  return `#${mixed.map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}
