import { FACES, type FaceSpec } from '../../../packages/faces/src';
import { AVATAR_FACES, type AvatarFace } from '../agents/avatar-look';

export { decalTransform } from '../../../packages/faces/src';

export type AvatarFaceSpec = FaceSpec;

export const AVATAR_FACE_SPECS = FACES as Record<AvatarFace, AvatarFaceSpec>;

export const GAZE_ARC = 4;
export const GAZE_REACH_PX = 260;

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
