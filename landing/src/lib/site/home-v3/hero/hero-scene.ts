const INK = '#0a0a0a';
const DEEP = '#001a66';
const NAVY = '#0038a8';
const BLUE = '#004dff';
const ORANGE = '#ff5100';
const AMBER = '#ff8a3d';
const STAR = '#8fb0ff';

const SKY = [INK, DEEP, NAVY, BLUE, ORANGE, AMBER];
const SUN_DISC = [ORANGE, AMBER];
const WATER = [NAVY, DEEP, INK];

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
];

const STAR_SEED = 7;
const SPECK_SEED = 19;
const GLINT_SEED = 43;

const HORIZON = 0.12;
const SUN_X = 0.72;
const SUN_RADIUS = 0.105;
const HALO_REACH = 0.4;
const RAY_COUNT = 11;
const STRIPE_PERIOD = 4;
const FAR_RISE = 0.05;
const MID_RISE = 0.018;

type Size = { cols: number; rows: number };
type Cell = (x: number, y: number) => string;

const hash = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(seed + 3266489917, 374761393);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const ramp = (colors: readonly string[], t: number, x: number, y: number): string => {
  const scaled = Math.min(Math.max(t, 0), 0.9999) * (colors.length - 1);
  const index = Math.floor(scaled);
  const threshold = (BAYER[y & 3][x & 3] + 0.5) / 16;
  return scaled - index > threshold ? colors[index + 1] : colors[index];
};

const wave = (x: number, phase: number, amp: number, freq: number): number => Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.7 + phase * 1.9) * amp * 0.4;

export const heroCell = ({ cols, rows }: Size, time = 0): Cell => {
  const horizon = rows * HORIZON;
  const sunX = cols * SUN_X;
  const radius = rows * SUN_RADIUS;
  const reach = rows * HALO_REACH;
  const haloBreath = 0.96 + 0.04 * Math.sin(time * 0.65);
  const rayPhase = time * 0.07;
  const cloudDrift = time * 0.42;
  const speckShift = Math.floor(time * 0.65);

  const far = (x: number) => horizon - rows * FAR_RISE + wave(x, 1.3, rows * 0.025, 0.05);
  const mid = (x: number) => horizon - rows * MID_RISE + wave(x, 4.1, rows * 0.01, 0.07);

  const sun = (x: number, y: number): string | null => {
    const dx = x - sunX;
    const dy = y - horizon;
    if (Math.hypot(dx, dy * 1.05) >= radius) {
      return null;
    }

    const stripe = Math.floor(-dy) % STRIPE_PERIOD;
    if (stripe < 1 && -dy < radius * 0.45) {
      return null;
    }

    return ramp(SUN_DISC, 1 - (-dy + radius) / (radius * 2), x, y);
  };

  const sky = (x: number, y: number): string => {
    const dx = x - sunX;
    const dy = (y - horizon) * 1.1;
    const distance = Math.hypot(dx, dy);
    const base = Math.pow(Math.min(y / horizon, 1), 1.5) * 0.8;
    const halo = Math.pow(Math.max(0, 1 - distance / reach), 2) * haloBreath;
    const ray = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) * RAY_COUNT + rayPhase);
    const glow = halo * (0.8 + 0.3 * ray);
    const fade = Math.min(y / (horizon * 0.9), 1);

    const starRoll = hash(x, y, STAR_SEED);
    if (starRoll > 0.975 + 0.02 * fade && glow < 0.1) {
      const phase = hash(x, y, STAR_SEED + 3) * Math.PI * 2;
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.15 + phase);
      if (pulse > 0.22) {
        return hash(x, y, STAR_SEED + 1) > 0.86 ? AMBER : STAR;
      }
    }

    const cloudBand = Math.exp(-Math.pow((y - horizon * 0.52) / Math.max(horizon * 0.22, 1), 2));
    const cloudNoise = 0.5 + 0.5 * Math.sin((x - cloudDrift) * 0.09 + Math.sin(y * 0.25) * 1.2);
    const cloudLift = cloudBand * Math.max(0, cloudNoise - 0.58) * 0.2;

    return ramp(SKY, base + glow * 0.9 + cloudLift, x, y);
  };

  const water = (x: number, y: number): string => {
    const depth = (y - horizon) / (rows - horizon);
    const sway = Math.sin(time * 1.25 + y * 0.42) * (0.8 + depth * 2.2);
    const across = Math.abs(x - sunX + sway);
    const spread = radius * (0.5 + depth * 1.6);
    const rowSeed = hash(Math.floor(y / 2), 0, GLINT_SEED);
    const shimmer = 0.5 + 0.5 * Math.sin(time * 1.45 + rowSeed * 12.56 + x * 0.12);
    const streak = rowSeed * (0.82 + 0.22 * shimmer);

    if (y % 2 === 0 && across < spread * (1 - streak * 0.68) && streak > 0.26) {
      return streak > 0.58 ? AMBER : ORANGE;
    }

    const driftX = y % 3 === 0 ? x - speckShift : x + Math.floor(speckShift * 0.5);
    if (hash(driftX, y, SPECK_SEED) > 0.985 - depth * 0.018) {
      return NAVY;
    }

    const ripple = Math.sin(y * 0.35 - time * 0.9 + x * 0.06) * 0.035;
    return ramp(WATER, depth * 1.4 + ripple, x, y);
  };

  return (x, y) => {
    const lit = sun(x, y);
    if (lit && y <= horizon) {
      return lit;
    }

    if (y >= horizon) {
      return water(x, y);
    }

    if (y >= mid(x)) {
      return ramp([DEEP, INK], (y - mid(x)) / (rows * 0.04), x, y);
    }

    if (y >= far(x)) {
      return ramp([NAVY, DEEP], (y - far(x)) / (rows * 0.06), x, y);
    }

    return sky(x, y);
  };
};
