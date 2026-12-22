export type Pixel = { col: number; row: number; blue: boolean; strength: number };

type Spec = { seed: number; cols: number; rows: number; fade: number };

const LCG_MUL = 1664525;
const LCG_ADD = 1013904223;
const LCG_MOD = 4294967296;
const BLUE_SHARE = 0.4;

const randomOf = (seed: number) => {
  let state = seed;

  return () => {
    state = (state * LCG_MUL + LCG_ADD) % LCG_MOD;

    return state / LCG_MOD;
  };
};

export function pixelsOf({ seed, cols, rows, fade }: Spec): Pixel[] {
  const next = randomOf(seed);
  const cells: Pixel[] = [];

  for (let row = 0; row < rows; row++) {
    const density = Math.pow(1 - row / rows, fade);

    for (let col = 0; col < cols; col++) {
      const chance = next();
      const tone = next();
      const strength = next();

      if (chance < density) {
        cells.push({ col, row, blue: tone < BLUE_SHARE, strength: strength * density });
      }
    }
  }

  return cells;
}
