import { FACE_COLORS, knownColor } from './colors';
import { SHAPE_IDS } from './shapes';

export const AVATAR_FACES = ['wide', 'dot', 'wink', 'sleepy', 'squint', 'curious', 'smile', 'grin', 'happy', 'laugh', 'sad', 'visor', 'focus', 'surprise'] as const;

export type AvatarFace = (typeof AVATAR_FACES)[number];

export type AvatarLook = { face: AvatarFace; color: string; shape: string };

export const AVATAR_COLORS: string[] = FACE_COLORS.map((one) => one.base);

const SHAPE_STRIDE = 5;

export const LOOK_COUNT = AVATAR_FACES.length * AVATAR_COLORS.length;

const SEED_RADIX = 36;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const SEED_LENGTH = 6;
const MAX_REROLLS = 32;

function hashOf(seed: string): number {
  let hash = FNV_OFFSET;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0;
  }

  return hash;
}

const shapeAt = (slot: number): string => SHAPE_IDS[(slot * SHAPE_STRIDE + Math.floor(slot / AVATAR_FACES.length)) % SHAPE_IDS.length];

const lookAt = (slot: number): AvatarLook => ({ face: AVATAR_FACES[slot % AVATAR_FACES.length], color: AVATAR_COLORS[(slot + Math.floor(slot / AVATAR_FACES.length)) % AVATAR_COLORS.length], shape: shapeAt(slot) });

const GRAIN_PRIME = 31;
const GRAIN_BUCKETS = 14;

export const grainSeedOf = (seed: string): number => [...seed].reduce((sum, char) => (sum * GRAIN_PRIME + char.charCodeAt(0)) % GRAIN_BUCKETS, 0);

const homeOf = (seed: string): number => hashOf(seed) % LOOK_COUNT;

export const homeLookOf = (seed: string): AvatarLook => lookAt(homeOf(seed));

export function assignLooks(seeds: string[]): AvatarLook[] {
  const taken = new Set<number>();
  const faces = new Set<string>();

  return seeds.map((seed) => {
    const wantsNewFace = faces.size < AVATAR_FACES.length;
    let slot = homeOf(seed);
    while ((taken.has(slot) || (wantsNewFace && faces.has(AVATAR_FACES[slot % AVATAR_FACES.length]))) && taken.size < LOOK_COUNT) {
      slot = (slot + 1) % LOOK_COUNT;
    }
    taken.add(slot);
    faces.add(AVATAR_FACES[slot % AVATAR_FACES.length]);

    return lookAt(slot);
  });
}

export const sameLook = (a: AvatarLook, b: AvatarLook): boolean => a.face === b.face && a.color === b.color;

export function nextSeed(seeds: string[], at: number): string {
  const now = assignLooks(seeds)[at];
  let seed = '';
  for (let tries = 0; tries < MAX_REROLLS; tries++) {
    seed = Math.random().toString(SEED_RADIX).slice(2, 2 + SEED_LENGTH);
    if (!sameLook(assignLooks(seeds.map((one, index) => (index === at ? seed : one)))[at], now)) {
      return seed;
    }
  }

  return seed;
}

export const faceFrom = (raw: string | undefined): AvatarFace | undefined => AVATAR_FACES.find((face) => face === raw?.trim().toLowerCase());

export const colorFrom = (raw: string | undefined): string | undefined => knownColor(raw?.trim().toLowerCase() ?? '')?.base;
