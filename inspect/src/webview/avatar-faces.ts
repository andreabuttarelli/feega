import { AVATAR_FACES, type AvatarFace } from '../agents/avatar-look';

export type AvatarFeature =
  | { kind: 'capsule'; x: number; y: number; w: number; h: number; tilt?: number }
  | { kind: 'dot'; x: number; y: number; r: number }
  | { kind: 'arc'; x: number; y: number; w: number; h: number; up?: boolean; weight?: number };

export type AvatarFaceSpec = { yaw: number; roll: number; features: AvatarFeature[] };

export const AVATAR_FACE_SPECS: Record<AvatarFace, AvatarFaceSpec> = {
  wide: { yaw: 7.8, roll: 5, features: [{ kind: 'dot', x: -6.4, y: -3.4, r: 4.4 }, { kind: 'dot', x: 6.4, y: -3.4, r: 4.4 }] },
  dot: { yaw: 8.2, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -2.2, r: 2.7 }, { kind: 'dot', x: 5.8, y: -2.2, r: 2.7 }] },
  wink: { yaw: 6.6, roll: 5, features: [{ kind: 'capsule', x: -5.8, y: -3, w: 7.4, h: 3.3 }, { kind: 'dot', x: 5.8, y: -3, r: 4 }] },
  sleepy: { yaw: 7.6, roll: 5, features: [{ kind: 'capsule', x: -5.9, y: -2.6, w: 7.8, h: 3.3 }, { kind: 'capsule', x: 5.9, y: -2.6, w: 7.8, h: 3.3 }] },
  smile: { yaw: 7, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -4.8, r: 3.1 }, { kind: 'dot', x: 5.8, y: -4.8, r: 3.1 }, { kind: 'arc', x: 0, y: 4.2, w: 12, h: 3.4, weight: 3 }] },
  happy: { yaw: 7.8, roll: 5, features: [{ kind: 'arc', x: -5.8, y: -2.6, w: 7.6, h: 3.6, up: true, weight: 3 }, { kind: 'arc', x: 5.8, y: -2.6, w: 7.6, h: 3.6, up: true, weight: 3 }] },
  visor: { yaw: 6.2, roll: 4, features: [{ kind: 'capsule', x: 0, y: -2.6, w: 18, h: 8.4 }] },
  surprise: { yaw: 8, roll: 5, features: [{ kind: 'dot', x: -5.6, y: -5.2, r: 2.9 }, { kind: 'dot', x: 5.6, y: -5.2, r: 2.9 }, { kind: 'dot', x: 0.4, y: 4.6, r: 3.2 }] },
  squint: { yaw: 7.4, roll: 5, features: [{ kind: 'capsule', x: -5.9, y: -2.8, w: 6.8, h: 3.2, tilt: -24 }, { kind: 'capsule', x: 5.9, y: -2.8, w: 6.8, h: 3.2, tilt: 24 }] },
  curious: { yaw: 7.6, roll: 9, features: [{ kind: 'dot', x: -6.2, y: -3.2, r: 4.6 }, { kind: 'dot', x: 6.2, y: -3.2, r: 2.6 }] },
  grin: { yaw: 7.2, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -4.6, r: 2.9 }, { kind: 'dot', x: 5.8, y: -4.6, r: 2.9 }, { kind: 'capsule', x: 0.2, y: 4.8, w: 10.6, h: 6 }] },
  laugh: { yaw: 7.4, roll: 5, features: [{ kind: 'arc', x: -5.8, y: -4.8, w: 7.4, h: 3.4, up: true, weight: 3 }, { kind: 'arc', x: 5.8, y: -4.8, w: 7.4, h: 3.4, up: true, weight: 3 }, { kind: 'dot', x: 0.4, y: 5, r: 3.4 }] },
  sad: { yaw: 7, roll: 4, features: [{ kind: 'dot', x: -5.8, y: -3.6, r: 3 }, { kind: 'dot', x: 5.8, y: -3.6, r: 3 }, { kind: 'arc', x: 0, y: 6.2, w: 11, h: 3.2, up: true, weight: 3 }] },
  focus: { yaw: 6.4, roll: 4, features: [{ kind: 'capsule', x: 0, y: -2.6, w: 17, h: 4.4 }] }
};

export const BALL_RADIUS = 20;
export const MAX_ANGLE = 1.15;
export const GAZE_ARC = 4;
export const GAZE_REACH_PX = 260;

const CENTRE = 20;
const DARK_INK = '#111111';
const LIGHT_INK = '#ffffff';
const LIGHT_FILL_LUMINANCE = 0.68;
const MIN_HEIGHT_SQUARED = 1e-4;
const DECIMALS = 1000;

const round = (n: number): number => Math.round(n * DECIMALS) / DECIMALS;

function luminanceOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export const inkOn = (fill: string): string => (luminanceOf(fill) > LIGHT_FILL_LUMINANCE ? DARK_INK : LIGHT_INK);

export function decalTransform(x: number, y: number, tilt = 0): string {
  const rho = Math.hypot(x, y);
  const angle = Math.min(rho / BALL_RADIUS, MAX_ANGLE);
  const k = rho === 0 ? 0 : Math.sin(angle) / rho;
  const u = x * k;
  const v = y * k;
  const w = Math.cos(angle);
  const nv = Math.sqrt(Math.max(1 - v * v, MIN_HEIGHT_SQUARED));
  const m = `matrix(${round(w / nv)} 0 ${round(-(u * v) / nv)} ${round(nv)} ${round(CENTRE + BALL_RADIUS * u)} ${round(CENTRE + BALL_RADIUS * v)})`;

  return tilt ? `${m} rotate(${tilt})` : m;
}

export const LOADING_FACE_CYCLE: AvatarFace[] = ['wide', 'happy', 'dot', 'smile', 'wink', 'visor', 'squint', 'curious'];

export const LOADING_FACE_MS = 2400;

export function loadingFaceAt(elapsedMs: number): AvatarFace {
  const step = Math.floor(Math.max(0, elapsedMs) / LOADING_FACE_MS) % LOADING_FACE_CYCLE.length;

  return LOADING_FACE_CYCLE[step];
}

export function cycleFaceAt(rest: AvatarFace, elapsedMs: number): AvatarFace {
  const step = Math.floor(Math.max(0, elapsedMs) / LOADING_FACE_MS);
  if (step === 0) {
    return rest;
  }
  const offset = AVATAR_FACES.indexOf(rest);

  return LOADING_FACE_CYCLE[(offset + step) % LOADING_FACE_CYCLE.length];
}

export type AvatarMove = 'nod' | 'tilt' | 'stretch';
export type AvatarBeat = { face: AvatarFace; move: AvatarMove | null; holdMs: number };

type AlivePhase = { until: number; faces: AvatarFace[]; moves: AvatarMove[]; chance: number; hold: [number, number] };

const ALIVE_PHASES: AlivePhase[] = [
  { until: 9000, faces: ['wide', 'dot', 'curious', 'focus', 'squint'], moves: [], chance: 0, hold: [1800, 3400] },
  { until: 40000, faces: ['wide', 'dot', 'smile', 'wink', 'curious', 'focus', 'happy', 'visor'], moves: ['nod', 'tilt', 'stretch'], chance: 0.28, hold: [1200, 2800] },
  { until: Infinity, faces: ['sleepy', 'visor', 'squint', 'dot', 'wide', 'wink'], moves: ['stretch', 'tilt', 'nod'], chance: 0.45, hold: [2400, 4400] }
];

const GOLDEN = 0x9e3779b9;
const MIX_A = 0x21f0aaad;
const MIX_B = 0x735a2d97;
const SEED_MULTIPLIER = 2654435761;
const STEP_MULTIPLIER = 0x9e3779b1;
const UINT32 = 4294967296;

function mix(a: number): number {
  let t = (a + GOLDEN) | 0;
  t = Math.imul(t ^ (t >>> 16), MIX_A);
  t = Math.imul(t ^ (t >>> 15), MIX_B);

  return ((t ^ (t >>> 15)) >>> 0) / UINT32;
}

export function avatarBeatAt(step: number, seed: number, elapsedMs: number, prev: AvatarBeat | null = null, avoid: readonly AvatarFace[] = []): AvatarBeat {
  const phase = ALIVE_PHASES.find((one) => elapsedMs < one.until) ?? ALIVE_PHASES[ALIVE_PHASES.length - 1];
  const roll = (salt: number) => mix(Math.imul(seed, SEED_MULTIPLIER) + Math.imul(step, STEP_MULTIPLIER) + salt);
  const allowed = phase.faces.filter((face) => !avoid.includes(face));
  const pool = prev ? allowed.filter((face) => face !== prev.face) : allowed;
  const face = pool[Math.floor(roll(1) * pool.length)] ?? allowed[0];
  const moves = !prev?.move && phase.moves.length && roll(2) < phase.chance;
  const move = moves ? (phase.moves[Math.floor(roll(3) * phase.moves.length)] ?? null) : null;
  const holdMs = Math.round(phase.hold[0] + roll(4) * (phase.hold[1] - phase.hold[0]));

  return { face, move, holdMs };
}
