import { FACES } from './features';

export type AvatarMove = 'nod' | 'tilt' | 'stretch';
export type AvatarBeat = { face: string; move: AvatarMove | null; holdMs: number };

export type MoveOp = 'translateY' | 'scale' | 'rotate';
export type MoveFrame = { at: number; ops: Partial<Record<MoveOp, number>> };

export const BEAT_STAGGER_MS = 2400;
export const BEAT_SEED_RANGE = 1e9;

export const BEAT_MOVES: Record<AvatarMove, { ms: number; frames: MoveFrame[] }> = {
  nod: { ms: 700, frames: [{ at: 0, ops: { translateY: 0 } }, { at: 0.4, ops: { translateY: 2.6, scale: 0.97 } }, { at: 1, ops: { translateY: 0 } }] },
  tilt: { ms: 800, frames: [{ at: 0, ops: { rotate: 0 } }, { at: 0.35, ops: { rotate: -16 } }, { at: 0.7, ops: { rotate: 7 } }, { at: 1, ops: { rotate: 0 } }] },
  stretch: { ms: 1000, frames: [{ at: 0, ops: { scale: 1 } }, { at: 0.35, ops: { scale: 1.1, translateY: -1.5 } }, { at: 0.7, ops: { scale: 0.95 } }, { at: 1, ops: { scale: 1 } }] }
};

type AlivePhase = { until: number; moves: AvatarMove[]; chance: number; hold: [number, number] };

const ALIVE_PHASES: AlivePhase[] = [
  { until: 9000, moves: [], chance: 0, hold: [1800, 3400] },
  { until: 40000, moves: ['nod', 'tilt', 'stretch'], chance: 0.28, hold: [1200, 2800] },
  { until: Infinity, moves: ['stretch', 'tilt', 'nod'], chance: 0.45, hold: [2400, 4400] }
];

const FACE_LOOP = Object.keys(FACES);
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

const faceAfter = (face: string): string => FACE_LOOP[(FACE_LOOP.indexOf(face) + 1) % FACE_LOOP.length];

export function avatarBeatAt(step: number, seed: number, elapsedMs: number, prev: Pick<AvatarBeat, 'face' | 'move'>): AvatarBeat {
  const phase = ALIVE_PHASES.find((one) => elapsedMs < one.until) ?? ALIVE_PHASES[ALIVE_PHASES.length - 1];
  const roll = (salt: number) => mix(Math.imul(seed, SEED_MULTIPLIER) + Math.imul(step, STEP_MULTIPLIER) + salt);
  const moves = !prev.move && phase.moves.length && roll(2) < phase.chance;
  const move = moves ? (phase.moves[Math.floor(roll(3) * phase.moves.length)] ?? null) : null;
  const holdMs = Math.round(phase.hold[0] + roll(4) * (phase.hold[1] - phase.hold[0]));

  return { face: faceAfter(prev.face), move, holdMs };
}

export function beatSequence(start: string, seed: number): (elapsedMs: number) => AvatarBeat {
  let step = 0;
  let previous: Pick<AvatarBeat, 'face' | 'move'> = { face: start, move: null };

  return (elapsedMs) => {
    const next = avatarBeatAt(step++, seed, elapsedMs, previous);
    previous = next;

    return next;
  };
}
