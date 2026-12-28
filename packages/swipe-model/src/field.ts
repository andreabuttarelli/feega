import type { Veil } from './contrast';

const INK = '#0a0a0a';
const RAMP_STOPS = 5;

const PURPLE_FROM = 255;
const PURPLE_TO = 345;
const MIN_SATURATION = 0.25;

export function isPurplish(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0 || delta / max < MIN_SATURATION) {
    return false;
  }

  const sector = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  const hue = sector * 60;

  return hue >= PURPLE_FROM && hue <= PURPLE_TO;
}

export function paletteOf(ramp: readonly string[]): string[] {
  if (ramp.length !== RAMP_STOPS) {
    throw new Error('A face ramp has five colours');
  }

  return [INK, ramp[4], ramp[3], ramp[2], ramp[1]];
}

export const PANEL: Veil = { hex: '#080808', alpha: 0.86 };

export const TEXT_ON_PANEL = ['#f2f2f2', '#cccccc', '#a6a6a6', '#8c8c8c'] as const;

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];
const BAYER_SIZE = 4;
const BAYER_LEVELS = 16;
const ORB_X = 0.5;
const ORB_Y = 0.78;
const ORB_SWAY = 0.22;
const ORB_BOB = 0.07;
const ORB_REACH = 0.95;
const ORB_SQUASH = 0.62;
const TAU = Math.PI * 2;
const TOP_GLOW = 0.18;

export type FieldSpec = { cols: number; rows: number; colors: readonly string[]; phase: number };

export function fieldCells({ cols, rows, colors, phase }: FieldSpec): Uint8Array {
  const top = colors.length - 1;
  const cells = new Uint8Array(cols * rows);
  const centreX = (ORB_X + Math.sin(phase * TAU) * ORB_SWAY) * cols;
  const centreY = (ORB_Y + Math.cos(phase * TAU) * ORB_BOB) * rows;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const distance = Math.hypot((x - centreX) * ORB_SQUASH, y - centreY) / (rows * ORB_REACH);
      const heat = Math.max(0, 1 - distance) * 0.98 + (1 - y / rows) * TOP_GLOW * 0.5;
      const scaled = Math.min(Math.max(heat, 0), 0.9999) * top;
      const base = Math.floor(scaled);
      const threshold = (BAYER[y % BAYER_SIZE][x % BAYER_SIZE] + 0.5) / BAYER_LEVELS;

      cells[y * cols + x] = scaled - base > threshold ? base + 1 : base;
    }
  }

  return cells;
}
