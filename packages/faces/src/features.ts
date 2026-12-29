import type { Matrix } from './matrix';

export type Feature =
  | { kind: 'capsule'; x: number; y: number; w: number; h: number; tilt?: number }
  | { kind: 'dot'; x: number; y: number; r: number }
  | { kind: 'arc'; x: number; y: number; w: number; h: number; up?: boolean; weight?: number };

export type FaceSpec = { yaw: number; roll: number; features: Feature[] };

export const FACES: Record<string, FaceSpec> = {
  wide: { yaw: 7.8, roll: 5, features: [{ kind: 'dot', x: -6.4, y: -3.4, r: 4.4 }, { kind: 'dot', x: 6.4, y: -3.4, r: 4.4 }] },
  dot: { yaw: 8.2, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -2.2, r: 2.7 }, { kind: 'dot', x: 5.8, y: -2.2, r: 2.7 }] },
  wink: { yaw: 6.6, roll: 5, features: [{ kind: 'capsule', x: -5.8, y: -3, w: 7.4, h: 3.3 }, { kind: 'dot', x: 5.8, y: -3, r: 4 }] },
  sleepy: { yaw: 7.6, roll: 5, features: [{ kind: 'capsule', x: -5.9, y: -2.6, w: 7.8, h: 3.3 }, { kind: 'capsule', x: 5.9, y: -2.6, w: 7.8, h: 3.3 }] },
  smile: { yaw: 7, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -4.8, r: 3.1 }, { kind: 'dot', x: 5.8, y: -4.8, r: 3.1 }, { kind: 'arc', x: 0, y: 4.2, w: 12, h: 3.4, weight: 3 }] },
  happy: { yaw: 7.8, roll: 5, features: [{ kind: 'arc', x: -5.8, y: -2.6, w: 7.6, h: 3.6, up: true, weight: 3 }, { kind: 'arc', x: 5.8, y: -2.6, w: 7.6, h: 3.6, up: true, weight: 3 }] },
  visor: { yaw: 6.2, roll: 4, features: [{ kind: 'capsule', x: 0, y: -2.6, w: 18, h: 8.4 }] },
  squint: { yaw: 7.4, roll: 5, features: [{ kind: 'capsule', x: -5.9, y: -2.8, w: 6.8, h: 3.2, tilt: -24 }, { kind: 'capsule', x: 5.9, y: -2.8, w: 6.8, h: 3.2, tilt: 24 }] },
  curious: { yaw: 7.6, roll: 9, features: [{ kind: 'dot', x: -6.2, y: -3.2, r: 4.6 }, { kind: 'dot', x: 6.2, y: -3.2, r: 2.6 }] },
  focus: { yaw: 6.4, roll: 4, features: [{ kind: 'capsule', x: 0, y: -2.6, w: 17, h: 4.4 }] },
  surprise: { yaw: 8, roll: 5, features: [{ kind: 'dot', x: -5.6, y: -5.2, r: 2.9 }, { kind: 'dot', x: 5.6, y: -5.2, r: 2.9 }, { kind: 'dot', x: 0.4, y: 4.6, r: 3.2 }] },
  grin: { yaw: 7.2, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -4.6, r: 2.9 }, { kind: 'dot', x: 5.8, y: -4.6, r: 2.9 }, { kind: 'capsule', x: 0.2, y: 4.8, w: 10.6, h: 6 }] },
  laugh: { yaw: 7.4, roll: 5, features: [{ kind: 'arc', x: -5.8, y: -4.8, w: 7.4, h: 3.4, up: true, weight: 3 }, { kind: 'arc', x: 5.8, y: -4.8, w: 7.4, h: 3.4, up: true, weight: 3 }, { kind: 'dot', x: 0.4, y: 5, r: 3.4 }] },
  sad: { yaw: 7, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -3.6, r: 3 }, { kind: 'dot', x: 5.8, y: -3.6, r: 3 }, { kind: 'arc', x: 0, y: 6.2, w: 11, h: 3.2, up: true, weight: 3 }] }
};

const FACE_NAMES = Object.keys(FACES);
const FILLS = ['#ff5100', '#2563eb'];
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const BALL_RADIUS = 20;
const CENTRE = 20;
const MAX_ANGLE = 1.15;
const ARC_CONTROL = 1.1;
const LIGHT_LUMINANCE = 0.68;
const DECIMALS = 1000;

const round = (n: number): number => Math.round(n * DECIMALS) / DECIMALS;

const hashOf = (seed: string): number => {
  let hash = FNV_OFFSET;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0;
  }

  return hash;
};

export type BallLook = { face: string; fill: string };

export const lookOf = (seed: string): BallLook => {
  const hash = hashOf(seed);

  return { face: FACE_NAMES[hash % FACE_NAMES.length], fill: FILLS[(hash >>> 8) % FILLS.length] };
};

const luminanceOf = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

export const inkOn = (fill: string): string => (luminanceOf(fill) > LIGHT_LUMINANCE ? '#111111' : '#ffffff');

export function decalMatrix(x: number, y: number): Matrix {
  const rho = Math.hypot(x, y);
  const angle = Math.min(rho / BALL_RADIUS, MAX_ANGLE);
  const k = rho === 0 ? 0 : Math.sin(angle) / rho;
  const u = x * k;
  const v = y * k;
  const w = Math.cos(angle);
  const nv = Math.sqrt(Math.max(1 - v * v, 1e-4));

  return [round(w / nv), 0, round(-(u * v) / nv), round(nv), round(CENTRE + BALL_RADIUS * u), round(CENTRE + BALL_RADIUS * v)];
}

export function decalTransform(x: number, y: number, tilt = 0): string {
  const m = `matrix(${decalMatrix(x, y).join(' ')})`;

  return tilt ? `${m} rotate(${tilt})` : m;
}

export function arcPath(feature: { w: number; h: number; up?: boolean }): string {
  const bend = feature.up ? 1 : -1;
  const x = feature.w / 2;
  const ey = (bend * feature.h) / 2;
  const cy = -bend * ARC_CONTROL * feature.h;

  return `M ${round(-x)} ${round(ey)} Q 0 ${round(cy)} ${round(x)} ${round(ey)}`;
}
