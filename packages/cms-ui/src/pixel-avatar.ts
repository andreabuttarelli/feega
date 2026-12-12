export const AVATAR_GRID = 8;
export const AVATAR_PAD = 1.7;

export const AVATAR_PALETTE = {
  colors: ['#ff5a1f', '#ff8a3d', '#0a84ff', '#4da3ff', '#d1d1d6', '#8e8e93'],
  backgrounds: ['#1c1c1e', '#2c2c2e', '#3a3a3c']
};

export type Avatar = { cells: boolean[][]; color: string; background: string };

const HALF = Math.ceil(AVATAR_GRID / 2);
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

function hashOf(seed: string): number {
  let hash = FNV_OFFSET;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0;
  }

  return hash;
}

function randomFrom(seed: string): () => number {
  let state = hashOf(seed) || 1;

  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;

    return state / 4294967296;
  };
}

const pick = <T>(list: T[], next: () => number): T => list[Math.floor(next() * list.length)];

export function avatarOf(seed: string): Avatar {
  const next = randomFrom(seed);
  const color = pick(AVATAR_PALETTE.colors, next);
  const background = pick(AVATAR_PALETTE.backgrounds, next);
  const cells = Array.from({ length: AVATAR_GRID }, () => {
    const left = Array.from({ length: HALF }, () => next() > 0.5);

    return [...left, ...left.slice(0, AVATAR_GRID - HALF).reverse()];
  });
  if (!cells.flat().some(Boolean)) {
    cells[Math.floor(AVATAR_GRID / 2)][Math.floor(AVATAR_GRID / 2)] = true;
  }

  return { cells, color, background };
}
