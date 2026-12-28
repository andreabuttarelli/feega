import { SHADES, shadesOf, type FaceColor } from './face-colors';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const BAYER_SIDE = 4;
const BAYER_STRENGTH = 1.25;
const GRAIN_STRENGTH = 1.5;
const ANGLE_BASE = 0.95;
const ANGLE_SWING = 0.35;
const GRADIENT_GAIN = 1.28;
const GRADIENT_CURVE = 1.35;
const WAVE = 0.06;
const WAVE_FREQUENCY = 4;
const SEED_PERIOD = 14;

const hashOf = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(seed + 3, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export type Texture = { shades: { fill: string; path: string }[] };

const cache = new Map<string, Texture>();

const hex = (n: number): string => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

function shadeAt(x: number, y: number, cells: number, seed: number, ca: number, sa: number): number {
  const u = ((x + 0.5) / cells) * 2 - 1;
  const v = ((y + 0.5) / cells) * 2 - 1;
  let g = (u * ca + v * sa) * GRADIENT_GAIN;
  g = Math.sign(g) * Math.abs(g) ** GRADIENT_CURVE;
  g += WAVE * Math.sin(u * WAVE_FREQUENCY + seed);

  const grain = hashOf(x, y, seed % SEED_PERIOD);
  const q = (g * 0.5 + 0.5) * (SHADES - 1) + BAYER[(y % BAYER_SIDE) * BAYER_SIDE + (x % BAYER_SIDE)] * BAYER_STRENGTH + (grain - 0.5) * GRAIN_STRENGTH;

  return Math.max(0, Math.min(SHADES - 1, Math.round(q)));
}

export function textureOf(color: FaceColor, cells: number, seed: number): Texture {
  const key = `${color.base}|${cells}|${seed}`;
  const known = cache.get(key);
  if (known) {
    return known;
  }

  const angle = ANGLE_BASE + ANGLE_SWING * Math.sin(seed);
  const [ca, sa] = [Math.cos(angle), Math.sin(angle)];
  const rows: string[][] = Array.from({ length: SHADES }, () => []);

  for (let y = 0; y < cells; y++) {
    let start = 0;
    let run = -1;

    for (let x = 0; x <= cells; x++) {
      const shade = x === cells ? -1 : shadeAt(x, y, cells, seed, ca, sa);
      if (shade === run) {
        continue;
      }

      run >= 0 && rows[run].push(`M${start} ${y}h${x - start}v1h${start - x}z`);
      start = x;
      run = shade;
    }
  }

  const texture: Texture = {
    shades: shadesOf(color)
      .map(([r, g, b], at) => ({ fill: `#${hex(r)}${hex(g)}${hex(b)}`, path: rows[at].join('') }))
      .filter((shade) => shade.path !== '')
  };
  cache.set(key, texture);

  return texture;
}
