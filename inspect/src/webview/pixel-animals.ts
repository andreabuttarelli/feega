import { QUICK_ASK_SLUG } from '../agents/agent-def';

export const SPRITE_GRID = 10;
const HALF = SPRITE_GRID / 2;
const EYE = 'k';
const EMPTY = '.';
const INK = '#1c1c1e';
const TILE = '#1c1c1e';

export enum Idle {
  Off = 'off',
  On = 'on'
}

enum Motion {
  Flap = 'flap',
  Nudge = 'nudge'
}

const ORANGE = '#ff5100';
const ORANGE_SOFT = '#ff8a3d';
const BLUE = '#004dff';
const NEUTRAL = '#8a8780';
const LIGHT = '#f0eee9';

type Palette = { p: string; s: string; w: string; k: string };

type Sprite = { name: string; agent?: string; palette: Palette; motion: Motion; flap: [number, number]; rows: string[] };

const half = (rows: string[]): string[] => rows.map((row) => row + [...row].reverse().join(''));

const animal = (name: string, p: string, s: string, flap: [number, number], rows: string[]): Sprite => ({ name, palette: { p, s, w: LIGHT, k: INK }, motion: Motion.Flap, flap, rows: half(rows) });

const emblem = (name: string, agent: string, rows: string[]): Sprite => ({ name, agent, palette: { p: ORANGE, s: BLUE, w: NEUTRAL, k: INK }, motion: Motion.Nudge, flap: [0, SPRITE_GRID], rows });

export const SPRITES: Sprite[] = [
  animal('fox', ORANGE, ORANGE, [0, 2], ['p....', 'pp...', 'ppppp', 'pkppp', 'ppppp', 'pwwwk', '.wwww', '..www', '..ppp', '..p.p']),
  animal('owl', NEUTRAL, ORANGE, [0, 2], ['p....', 'pp...', 'ppppp', 'pwwwp', 'pwkws', 'pwwwp', 'ppppp', 'ppwww', '.pwww', '..s.s']),
  animal('cat', BLUE, BLUE, [0, 2], ['p....', 'pp...', 'ppppp', 'pkppp', 'ppppp', 'ppwwk', 'pppww', '.pppp', '..ppp', '..p.p']),
  animal('bear', ORANGE_SOFT, ORANGE_SOFT, [0, 2], ['pp...', 'pp...', '.pppp', 'pkppp', 'ppppp', 'ppwww', 'ppwwk', '.pppp', '..ppp', '..p.p']),
  animal('rabbit', LIGHT, ORANGE, [0, 4], ['..p..', '..ps.', '..ps.', '..ps.', '.pppp', 'pkppp', 'ppppp', 'ppppk', '..ppp', '.pp.p']),
  animal('frog', BLUE, BLUE, [0, 2], ['.www.', '.wkw.', 'ppppp', 'ppppp', 'pkkkk', 'ppppp', 'pppww', '.pppw', '..ppp', '..p.p']),
  animal('penguin', BLUE, ORANGE, [5, 8], ['..ppp', '.pppp', 'ppppp', 'pppkp', 'pppss', 'pwwww', 'pwwww', 'pwwww', '.pwww', '..sss']),
  animal('mouse', NEUTRAL, ORANGE, [0, 2], ['ppp..', 'pss..', 'ppppp', 'pkppp', 'ppppp', 'pppww', 'ppwwk', '.pppp', '..ppp', '..p.p']),
  animal('deer', ORANGE_SOFT, BLUE, [0, 2], ['s.s..', 'sss..', '.pppp', 'pkppp', 'ppppp', '.pwww', '.pwwk', '..ppp', '..ppp', '..p.p']),
  animal('hedgehog', NEUTRAL, ORANGE_SOFT, [8, 9], ['.....', '..ppp', '.pppp', 'ppppp', 'pppss', 'ppsks', 'ppsss', 'pppss', '.pppp', '..s.s']),
  animal('raccoon', NEUTRAL, NEUTRAL, [0, 2], ['pp...', 'ppp..', 'ppppp', 'pkwwp', 'ppppp', 'pppww', 'pppwk', '.pppp', '..ppp', '..p.p']),
  animal('duck', LIGHT, ORANGE, [6, 8], ['.....', '..ppp', '.pppp', 'pkppp', 'ppppp', 'pppss', '.ppss', 'pppp.', 'ppppp', '..ss.']),
  emblem('eye', 'ux-reviewer', ['..........', '...ssss...', '..s....s..', '.s..pp..s.', 's..pppp..s', 's..pppp..s', '.s..pp..s.', '..s....s..', '...ssss...', '..........']),
  emblem('brush', QUICK_ASK_SLUG, ['.......ss.', '......sss.', '.....sss..', '....sss...', '...sss....', '..ppp.....', '.pppp.....', '.ppp......', '..........', '..........']),
  emblem('pen', 'copy-editor', ['........ww', '.......www', '......www.', '.....www..', '....www...', '...www....', '..wwp.....', '.pp.......', 'p.........', '..........']),
  emblem('flag', 'flow-tester', ['..w.......', '..wpp.....', '..wpppp...', '..wpppp...', '..wpp.....', '..w.......', '..w.......', '..w.......', '.www......', '..........'])
];

export const ANIMAL_COUNT = SPRITES.filter((one) => !one.agent).length;
const EMBLEMS = SPRITES.filter((one) => one.agent);
const SEED_RADIX = 36;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const SEED_LENGTH = 6;
const MAX_REROLLS = 32;

export type Pixel = { x: number; y: number; fill: string };

export type Frames = { base: Pixel[]; blink: Pixel[]; flap: Pixel[] };

export type Character = { animal: string; background: string; frames: Frames };

function hashOf(seed: string): number {
  let hash = FNV_OFFSET;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0;
  }

  return hash;
}

const homeOf = (seed: string): number => hashOf(seed) % ANIMAL_COUNT;

export function assignAnimals(seeds: string[]): number[] {
  const taken = new Set<number>();

  return seeds.map((seed) => {
    let index = homeOf(seed);
    while (taken.has(index) && taken.size < ANIMAL_COUNT) {
      index = (index + 1) % ANIMAL_COUNT;
    }
    taken.add(index);

    return index;
  });
}

export function emblemOf(seed: string): number {
  const named = SPRITES.findIndex((one) => one.agent === seed);

  return named >= 0 ? named : ANIMAL_COUNT + (hashOf(seed) % EMBLEMS.length);
}

export function nextSeed(seeds: string[], at: number): string {
  const now = assignAnimals(seeds)[at];
  let seed = '';
  for (let tries = 0; tries < MAX_REROLLS; tries++) {
    seed = Math.random().toString(SEED_RADIX).slice(2, 2 + SEED_LENGTH);
    if (assignAnimals(seeds.map((one, index) => (index === at ? seed : one)))[at] !== now) {
      return seed;
    }
  }

  return seed;
}

const gridOf = (sprite: Sprite): string[][] => sprite.rows.map((row) => [...row]);

function flapped(grid: string[][], sprite: Sprite): string[][] {
  if (sprite.motion === Motion.Nudge) {
    return grid.map((row) => [EMPTY, ...row.slice(0, -1)]);
  }
  const [from, to] = sprite.flap;

  return grid.map((row, y) => {
    if (y < from || y >= to) {
      return row;
    }

    return row.map((cell, x) => {
      if (x < HALF - 1) {
        return row[x + 1];
      }
      if (x > HALF) {
        return row[x - 1];
      }

      return cell;
    });
  });
}

const lidOf = (row: string[], x: number, sprite: Sprite): string => {
  const near = [row[x - 1], row[x + 1]].find((cell) => cell && cell !== EYE && cell !== EMPTY) ?? 'p';

  return sprite.palette[near as keyof Palette];
};

function pixelsOf(grid: string[][], sprite: Sprite, blink: boolean): Pixel[] {
  const pixels: Pixel[] = [];
  grid.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell === EMPTY) {
        return;
      }
      const fill = cell === EYE && blink ? lidOf(row, x, sprite) : sprite.palette[cell as keyof Palette];
      pixels.push({ x, y, fill });
    });
  });

  return pixels;
}

export function characterOf(seed: string, index: number = homeOf(seed)): Character {
  const sprite = SPRITES[index];
  const grid = gridOf(sprite);

  return {
    animal: sprite.name,
    background: TILE,
    frames: { base: pixelsOf(grid, sprite, false), blink: pixelsOf(grid, sprite, true), flap: pixelsOf(flapped(grid, sprite), sprite, false) }
  };
}
