export const AVATAR_SIZE = 8;

export const ORANGE = '#ff6a1a';
export const BLUE = '#2f6bff';
export const OFF_WHITE = '#f3f1ec';
export const GREY_LIGHT = '#a8a8a8';
export const GREY_DARK = '#4a4a4a';
export const NEAR_BLACK = '#141414';

export const AVATAR_PALETTE = [ORANGE, BLUE, OFF_WHITE, GREY_LIGHT, GREY_DARK, NEAR_BLACK];

const BODIES = [ORANGE, BLUE];
const ACCENTS = [OFF_WHITE, GREY_LIGHT, GREY_DARK];
const BACKGROUNDS = [NEAR_BLACK, GREY_DARK];
const FILL_ODDS = 0.55;
const HALF = AVATAR_SIZE / 2;
const SEED_LENGTH = 6;

export type Cell = { x: number; y: number; color: string };

function generator(seed: string): () => number {
  let state = [...seed].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 2166136261);

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(list: T[], next: () => number): T => list[Math.floor(next() * list.length)];

export function avatarOf(seed: string): Cell[] {
  const next = generator(seed);
  const background = pick(BACKGROUNDS, next);
  const body = pick(BODIES, next);
  const accent = pick(ACCENTS, next);
  const cells: Cell[] = [];

  for (let y = 0; y < AVATAR_SIZE; y++) {
    for (let x = 0; x < HALF; x++) {
      const roll = next();
      const color = roll < FILL_ODDS ? body : roll < FILL_ODDS + 0.15 ? accent : background;
      cells.push({ x, y, color }, { x: AVATAR_SIZE - 1 - x, y, color });
    }
  }

  return cells;
}

export function avatarSvg(seed: string): string {
  const rects = avatarOf(seed).map((cell) => `<rect x="${cell.x}" y="${cell.y}" width="1" height="1" fill="${cell.color}"/>`);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${AVATAR_SIZE} ${AVATAR_SIZE}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

export const randomSeed = (): string => Math.random().toString(36).slice(2, 2 + SEED_LENGTH) + Date.now().toString(36).slice(-3);
