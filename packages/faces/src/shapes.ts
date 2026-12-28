export type ShapeRow = { id: string; radius: (angle: number) => number; fit: number; lift: number };

const TAU = Math.PI * 2;
const UP = -Math.PI / 2;
const SAMPLES = 120;
const CENTRE = 20;
const BODY_RADIUS = 17.6;
const CENTROID_SHIFT = 0.75;
const DECIMALS = 100;

const poly = (sides: number, power: number, rotation: number) => (angle: number): number => {
  let sum = 0;
  for (let i = 0; i < sides; i++) {
    const c = Math.cos(angle - rotation - (i * TAU) / sides);
    if (c > 0) {
      sum += c ** power;
    }
  }

  return sum ** (-1 / power);
};

const superellipse = (w: number, h: number, power: number) => (angle: number): number => (Math.abs(Math.cos(angle) / w) ** power + Math.abs(Math.sin(angle) / h) ** power) ** (-1 / power);

const union = (power: number, ...shapes: ((angle: number) => number)[]) => (angle: number): number => shapes.reduce((sum, shape) => sum + shape(angle) ** power, 0) ** (1 / power);

const LOBE_POWER = 14;

const lobes = (count: number, distance: number, size: number, rotation: number) => (angle: number): number => {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const b = angle - rotation - (i * TAU) / count;
    const q = size * size - (distance * Math.sin(b)) ** 2;
    if (q > 0 && Math.cos(b) > 0) {
      sum += (distance * Math.cos(b) + Math.sqrt(q)) ** LOBE_POWER;
    }
  }

  return sum ** (1 / LOBE_POWER);
};

const pill = (angle: number): number => {
  const half = 0.74;
  const reach = 0.6;
  const c = Math.abs(Math.cos(angle));
  const s = Math.abs(Math.sin(angle));

  return (s * reach) / (c || 1e-9) >= half ? half / s : reach * c + Math.sqrt(half * half - reach * reach * s * s);
};

const DOME_POWER = 12;
const DOME_HEIGHT = 0.52;

const dome = (angle: number): number => (1 + (Math.max(0, Math.sin(angle)) / DOME_HEIGHT) ** DOME_POWER) ** (-1 / DOME_POWER);

const DROP_LENGTH = 1.62;
const DROP_POWER = 16;
const DROP_BASE = 1.5;

const drop = (angle: number): number => {
  const spread = Math.acos(1 / DROP_LENGTH);
  const away = Math.abs((((angle - UP + Math.PI) % TAU) + TAU) % TAU - Math.PI);
  const r = away < spread ? 1 / Math.cos(spread - away) : 1;

  return (r ** -DROP_POWER + DROP_BASE ** -DROP_POWER) ** (-1 / DROP_POWER);
};

const BURST_WAVES = 12;
const BURST_DEPTH = 0.055;

export const SHAPES: ShapeRow[] = [
  { id: 'circle', radius: () => 1, fit: 1, lift: 0 },
  { id: 'squircle', radius: superellipse(1, 1, 4.5), fit: 0.94, lift: 0 },
  { id: 'diamond', radius: poly(4, 14, Math.PI / 4), fit: 0.92, lift: 0 },
  { id: 'triangle', radius: poly(3, 9, Math.PI / 2), fit: 0.88, lift: 3.4 },
  { id: 'pentagon', radius: poly(5, 18, Math.PI / 2), fit: 1, lift: 0 },
  { id: 'hexagon', radius: poly(6, 22, 0), fit: 1, lift: 0 },
  { id: 'octagon', radius: poly(8, 34, Math.PI / 8), fit: 1, lift: 0 },
  { id: 'pill', radius: pill, fit: 0.9, lift: 0 },
  { id: 'dome', radius: dome, fit: 0.9, lift: -1.2 },
  { id: 'drop', radius: drop, fit: 0.92, lift: 3 },
  { id: 'clover', radius: lobes(4, 0.62, 0.56, Math.PI / 4), fit: 0.92, lift: 0 },
  { id: 'cross', radius: union(9, superellipse(1.12, 0.56, 5), superellipse(0.56, 1.12, 5)), fit: 0.88, lift: 0 },
  { id: 'flower', radius: lobes(6, 0.72, 0.42, Math.PI / 6), fit: 0.95, lift: 0 },
  { id: 'burst', radius: (angle) => 1 + BURST_DEPTH * Math.cos(BURST_WAVES * angle), fit: 1, lift: 0 }
];

export const SHAPE_IDS: string[] = SHAPES.map((row) => row.id);

const round = (n: number): number => Math.round(n * DECIMALS) / DECIMALS;

export function outlineOf(row: ShapeRow): string {
  const radii = Array.from({ length: SAMPLES }, (_, i) => row.radius((i * TAU) / SAMPLES));
  let area = 0;
  let cx = 0;
  let cy = 0;

  radii.forEach((r, i) => {
    const a = (i * TAU) / SAMPLES;
    const b = ((i + 1) * TAU) / SAMPLES;
    const next = radii[(i + 1) % SAMPLES];
    const cross = r * Math.cos(a) * next * Math.sin(b) - next * Math.cos(b) * r * Math.sin(a);
    area += cross / 2;
    cx += ((r * Math.cos(a) + next * Math.cos(b)) * cross) / 6;
    cy += ((r * Math.sin(a) + next * Math.sin(b)) * cross) / 6;
  });

  const scale = Math.sqrt((BODY_RADIUS * BODY_RADIUS * Math.PI) / area);
  const dx = (-cx / area) * scale * CENTROID_SHIFT;
  const dy = (-cy / area) * scale * CENTROID_SHIFT;

  return `${radii.map((r, i) => `${i ? 'L' : 'M'}${round(CENTRE + dx + r * scale * Math.cos((i * TAU) / SAMPLES))} ${round(CENTRE + dy + r * scale * Math.sin((i * TAU) / SAMPLES))}`).join('')}Z`;
}
