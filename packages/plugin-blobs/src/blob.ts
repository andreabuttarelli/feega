export enum GradientKind {
  Linear = 'linear',
  Radial = 'radial'
}

export enum Animation {
  None = 'none',
  Morph = 'morph',
  Drift = 'drift'
}

export type Blob = {
  seed: number;
  points: number;
  irregularity: number;
  gradient: GradientKind;
  colors: string[];
  angle: number;
  animation: Animation;
  speed: number;
  blur: number;
};

export type Attribute = { name: string; value: string };

export const BOX = 200;
export const POINTS_RANGE = { min: 3, max: 12 };
export const IRREGULARITY_RANGE = { min: 0, max: 100 };
export const ANGLE_RANGE = { min: 0, max: 360 };
export const SPEED_RANGE = { min: 1, max: 10 };
export const BLUR_RANGE = { min: 0, max: 30 };
export const COLOUR_COUNTS = [2, 3];

export const DEFAULT_BLOB: Blob = {
  seed: 20260,
  points: 6,
  irregularity: 40,
  gradient: GradientKind.Linear,
  colors: ['#7c5cff', '#ff7ac8'],
  angle: 135,
  animation: Animation.None,
  speed: 5,
  blur: 0
};

const MARKER = 'data-blob';
const CENTRE = BOX / 2;
const RADIUS = 85;
const MIN_RADIUS_SHARE = 0.55;
const FULL = 100;
const SEED_SPACE = 2 ** 32;
const MORPH_STRIDE = 0x9e3779b9;
const TENSION = 6;
const DECIMALS = 10;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const clamp = (value: number, range: { min: number; max: number }) => Math.min(range.max, Math.max(range.min, value));

const rounded = (value: number) => Math.round(value * DECIMALS) / DECIMALS;

function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / SEED_SPACE;
  };
}

type Point = { x: number; y: number };

function ringOf(blob: Blob, shape: number): Point[] {
  const next = generator(blob.seed + Math.imul(shape, MORPH_STRIDE));
  const share = blob.irregularity / FULL;
  return Array.from({ length: blob.points }, (_, i) => {
    const angle = (i / blob.points) * Math.PI * 2;
    const radius = RADIUS * (1 - share * (1 - MIN_RADIUS_SHARE) * next());
    return { x: CENTRE + radius * Math.cos(angle), y: CENTRE + radius * Math.sin(angle) };
  });
}

const at = (ring: Point[], i: number) => ring[(i + ring.length) % ring.length];

const pair = (point: Point) => `${rounded(point.x)} ${rounded(point.y)}`;

function curveOf(ring: Point[], i: number): string {
  const [before, from, to, after] = [at(ring, i - 1), at(ring, i), at(ring, i + 1), at(ring, i + 2)];
  const first = { x: from.x + (to.x - before.x) / TENSION, y: from.y + (to.y - before.y) / TENSION };
  const second = { x: to.x - (after.x - from.x) / TENSION, y: to.y - (after.y - from.y) / TENSION };
  return `C ${pair(first)} ${pair(second)} ${pair(to)}`;
}

export function pathOf(blob: Blob, shape = 0): string {
  const ring = ringOf(blob, shape);
  return `M ${pair(ring[0])} ${ring.map((_, i) => curveOf(ring, i)).join(' ')} Z`;
}

export function dataOf(blob: Blob): Record<string, string> {
  return {
    [MARKER]: '1',
    'data-seed': String(blob.seed),
    'data-points': String(blob.points),
    'data-irregularity': String(blob.irregularity),
    'data-gradient': blob.gradient,
    'data-colors': blob.colors.join(','),
    'data-angle': String(blob.angle),
    'data-animation': blob.animation,
    'data-speed': String(blob.speed),
    'data-blur': String(blob.blur)
  };
}

const numberOf = (text: string | undefined, fallback: number, range: { min: number; max: number }) => {
  const value = Number(text);
  return text === undefined || text.trim() === '' || !Number.isFinite(value) ? fallback : clamp(Math.round(value), range);
};

const choiceOf = <T extends string>(text: string | undefined, choices: T[], fallback: T): T => choices.find((choice) => choice === text) ?? fallback;

function colorsOf(text: string | undefined): string[] {
  const colors = (text ?? '').split(',').map((color) => color.trim());
  return COLOUR_COUNTS.includes(colors.length) && colors.every((color) => HEX.test(color)) ? colors : DEFAULT_BLOB.colors;
}

export function parseBlob(attributes: Attribute[]): Blob | null {
  const value = (name: string) => attributes.find((attribute) => attribute.name === name)?.value;
  if (value(MARKER) === undefined) {
    return null;
  }
  const seed = Number(value('data-seed'));
  return {
    seed: Number.isInteger(seed) && seed >= 0 ? seed : DEFAULT_BLOB.seed,
    points: numberOf(value('data-points'), DEFAULT_BLOB.points, POINTS_RANGE),
    irregularity: numberOf(value('data-irregularity'), DEFAULT_BLOB.irregularity, IRREGULARITY_RANGE),
    gradient: choiceOf(value('data-gradient'), Object.values(GradientKind), DEFAULT_BLOB.gradient),
    colors: colorsOf(value('data-colors')),
    angle: numberOf(value('data-angle'), DEFAULT_BLOB.angle, ANGLE_RANGE),
    animation: choiceOf(value('data-animation'), Object.values(Animation), DEFAULT_BLOB.animation),
    speed: numberOf(value('data-speed'), DEFAULT_BLOB.speed, SPEED_RANGE),
    blur: numberOf(value('data-blur'), DEFAULT_BLOB.blur, BLUR_RANGE)
  };
}

export const shuffled = (blob: Blob, random: () => number): Blob => ({ ...blob, seed: Math.floor(random() * SEED_SPACE) });
