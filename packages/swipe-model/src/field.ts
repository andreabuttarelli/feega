import type { Veil } from './contrast';

export enum AgentFill {
  Orange = 'orange',
  Blue = 'blue'
}

const INK = '#0a0a0a';

const COLORS: Record<AgentFill, readonly string[]> = {
  [AgentFill.Orange]: [INK, '#1c0a05', '#7a2500', '#ff5100', '#ff8a3d'],
  [AgentFill.Blue]: [INK, '#001a66', '#0038a8', '#004dff', '#5b8cff']
};

export const fieldColors = (fill: AgentFill): readonly string[] => COLORS[fill];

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

export type FieldSpec = { cols: number; rows: number; fill: AgentFill; phase: number };

export function fieldCells({ cols, rows, fill, phase }: FieldSpec): Uint8Array {
  const top = COLORS[fill].length - 1;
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
