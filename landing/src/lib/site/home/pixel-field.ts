export const PIXEL_PALETTE = ['#0d0d0d', '#17181c', '#22252d', '#1c2a4a', '#24407a', '#7a3418', '#c24a14'] as const;

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
] as const;

const BAYER_LEVELS = 16;
const TOP = PIXEL_PALETTE.length - 1;

export const pixelShade = (x: number, y: number, cols: number, rows: number, t: number): number => {
  const u = x / Math.max(cols - 1, 1);
  const v = y / Math.max(rows - 1, 1);

  const wave = Math.sin(u * 6 + t * 0.6) * 0.08 + Math.sin(u * 13 - t * 0.4 + v * 4) * 0.04;
  const level = Math.min(Math.max(v + wave, 0), 1) * TOP;

  const base = Math.floor(level);
  const threshold = (BAYER[y % 4][x % 4] + 0.5) / BAYER_LEVELS;
  return Math.min(base + (level - base > threshold ? 1 : 0), TOP);
};
