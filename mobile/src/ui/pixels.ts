export enum Tone {
  Orange = '#ff5100',
  OrangeDeep = '#a8340a',
  Blue = '#004dff',
  BlueDeep = '#0a2a80',
  Black = '#0a0a0a'
}

export type Cell = { col: number; row: number; tone: Tone };

const SEED_MIX = 2654435761;
const UINT = 4294967296;

const random = (seed: number) => {
  let state = (seed * SEED_MIX) >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / UINT;
  };
};

export const toneAt = (depth: number, roll: number): Tone => {
  const warm = depth;
  if (roll < 0.12) {
    return Tone.Black;
  }

  if (roll < warm * 0.85) {
    return roll < warm * 0.4 ? Tone.Orange : Tone.OrangeDeep;
  }

  return roll < 0.55 + (1 - warm) * 0.3 ? Tone.Blue : Tone.BlueDeep;
};

export function pixelField(seed: number, cols: number, rows: number): Cell[] {
  const next = random(seed);
  const cells: Cell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      cells.push({ col, row, tone: toneAt(row / (rows - 1), next()) });
    }
  }

  return cells;
}
