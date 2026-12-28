export type FaceColor = { base: string; ramp: [string, string, string, string, string] };

export const FACE_COLORS: FaceColor[] = [
  { base: '#ff5100', ramp: ['#ffc22e', '#ff8a1a', '#ff5100', '#e62a10', '#a5100f'] },
  { base: '#2b5cff', ramp: ['#5fd0ff', '#3a92ff', '#2b5cff', '#1738dd', '#0b1c8c'] },
  { base: '#e88a00', ramp: ['#ffd23a', '#f7a812', '#e88a00', '#d95a0a', '#a83208'] },
  { base: '#0f9d58', ramp: ['#9fdc4a', '#3fbf5a', '#0f9d58', '#067564', '#04474f'] },
  { base: '#f0283c', ramp: ['#ff9a4a', '#ff5a40', '#f0283c', '#b90f3c', '#6f0a30'] },
  { base: '#0d93b8', ramp: ['#4fe0d0', '#1fb8c8', '#0d93b8', '#0f68b0', '#123f8c'] },
  { base: '#e63e78', ramp: ['#ff9f94', '#f96a86', '#e63e78', '#bf2260', '#7f1240'] },
  { base: '#5a9e1f', ramp: ['#c8dc3c', '#86bf2c', '#5a9e1f', '#2a7d34', '#0d5540'] },
  { base: '#e8553f', ramp: ['#ffb35e', '#f87e4c', '#e8553f', '#c4323f', '#821c38'] },
  { base: '#4a4b55', ramp: ['#a2a5b2', '#70737f', '#4a4b55', '#2e2e35', '#1a1a1e'] },
  { base: '#0f7f7c', ramp: ['#5fd3a4', '#28aa94', '#0f7f7c', '#0b5a74', '#0b365c'] },
  { base: '#5f7794', ramp: ['#a9bed2', '#8299b3', '#5f7794', '#41587a', '#26385a'] },
  { base: '#2f86e8', ramp: ['#6fd6f5', '#45aef5', '#2f86e8', '#1f5cc8', '#173a8f'] },
  { base: '#a5561f', ramp: ['#e8a855', '#cb7a36', '#a5561f', '#77361a', '#451c10'] }
];

export const FEEGO_COLOR = 1;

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
