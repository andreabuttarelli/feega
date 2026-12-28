import { type FaceColor } from '../../../packages/swipe-model/src/face-colors';

export { FACE_COLORS, FEEGO_COLOR, type FaceColor } from '../../../packages/swipe-model/src/face-colors';

const BEFORE_THE_GRAIN: Record<string, string> = {
  '#f97316': '#ff5100',
  '#2563eb': '#2b5cff',
  '#64748b': '#5f7794',
  '#fdba74': '#e88a00',
  '#1e40af': '#2f86e8',
  '#cbd5e1': '#0d93b8',
  '#c2410c': '#a5561f',
  '#93c5fd': '#0f7f7c',
  '#3f3f46': '#4a4b55'
};

export const knownColor = (hex: string): FaceColor | undefined => {
  const base = BEFORE_THE_GRAIN[hex] ?? hex;

  return FACE_COLORS.find((one) => one.base === base);
};

export const colorOf = (hex: string): FaceColor => knownColor(hex) ?? FACE_COLORS[FEEGO_COLOR];

const CHANNEL_AT = [1, 3, 5];
const BYTE = 255;
const LINEAR_KNEE = 0.04045;
const WHITE_LUMINANCE = 1.05;

const channelsOf = (hex: string): number[] => CHANNEL_AT.map((at) => parseInt(hex.slice(at, at + 2), 16));

const linear = (byte: number): number => {
  const v = byte / BYTE;

  return v <= LINEAR_KNEE ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

export function whiteContrast(hex: string): number {
  const [r, g, b] = channelsOf(hex).map(linear);

  return WHITE_LUMINANCE / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

export const SHADES = 9;

export function shadesOf(color: FaceColor): number[][] {
  const stops = color.ramp.map(channelsOf);

  return Array.from({ length: SHADES }, (_, i) => {
    const x = i / 2;
    const a = Math.floor(x);
    const b = Math.min(stops.length - 1, a + 1);
    const f = x - a;

    return [0, 1, 2].map((j) => stops[a][j] + (stops[b][j] - stops[a][j]) * f);
  });
}
