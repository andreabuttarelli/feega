export const SPRITE_GRID = 16;
const HALF = SPRITE_GRID / 2;
const EYE = 'e';
const NOSE = 'n';
const INK = '#1c1c1e';
const EMPTY = '.';

export enum Idle {
  Off = 'off',
  On = 'on'
}

type Palette = { a: string; b: string; c: string; d: string };

type Animal = { name: string; background: string; palette: Palette; earRows: number; half: string[] };

export const ANIMALS: Animal[] = [
  {
    name: 'fox',
    background: '#2c2c2e',
    palette: { a: '#ff7a2f', b: '#c2410c', c: '#fff1e6', d: '#1c1c1e' },
    earRows: 2,
    half: ['..db....', '.daab...', '.daaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.accaaac', '.acccccc', '..cccccn', '...ccccc', '..aaaccc', '.aaaaccc', '.aaaaccc', '.aaaaaaa', '.bbaaaaa', '..bb....']
  },
  {
    name: 'owl',
    background: '#1c1c1e',
    palette: { a: '#8e8e93', b: '#636366', c: '#e5e5ea', d: '#ff8a3d' },
    earRows: 2,
    half: ['.bb.....', '.bab....', '.baaaaaa', '.aaaaaaa', '.accccaa', '.accecaa', '.accccad', '.aaaaadd', '.aaccccc', '.aacbcbc', '.aaccccc', '.aacbcbc', '.aaacccc', '..aaaaaa', '..dd.aaa', '..dd....']
  },
  {
    name: 'cat',
    background: '#3a3a3c',
    palette: { a: '#ffa04d', b: '#e0701f', c: '#fff3e0', d: '#1c1c1e' },
    earRows: 2,
    half: ['.d......', '.dad....', '.daaaaaa', '.aaaabaa', '.aaeaaaa', '.aaaaaaa', '.acccccn', '..cccccc', '...ccccc', '..aaaaaa', '.aaaaaaa', '.aabaaba', '.aaaaaaa', '.aaaaaaa', '.cc.aaaa', '.cc.....']
  },
  {
    name: 'bear',
    background: '#2c2c2e',
    palette: { a: '#c76a2b', b: '#7c3a14', c: '#f1d9bf', d: '#1c1c1e' },
    earRows: 2,
    half: ['.bbb....', '.bab....', '.baaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.aaaaccc', '.aaacccc', '.aaaaccn', '..aaaccc', '..aaaaaa', '.aaaaaaa', '.aaaaccc', '.aaaaccc', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'rabbit',
    background: '#3a3a3c',
    palette: { a: '#ececf1', b: '#aeaeb2', c: '#ffb98a', d: '#1c1c1e' },
    earRows: 4,
    half: ['..bbb...', '..bcb...', '..bcb...', '..bcb...', '..baaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.aaaaaan', '..aaaaaa', '..aaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'frog',
    background: '#1c1c1e',
    palette: { a: '#0a84ff', b: '#0a4fa8', c: '#a9d1ff', d: '#1c1c1e' },
    earRows: 0,
    half: ['.ccc....', '.cec....', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.abaaaaa', '.aaaaaaa', '.abbbbbb', '.aaaaaaa', '..aaaccc', '.aaacccc', '.aaacccc', '.aaaaccc', 'aaaaaaaa', 'aa.aaaaa']
  },
  {
    name: 'penguin',
    background: '#3a3a3c',
    palette: { a: '#2c2c2e', b: '#48484a', c: '#f2f2f7', d: '#ff8a3d' },
    earRows: 0,
    half: ['...aaaaa', '..aaaaaa', '.aaaaaaa', '.aaccccc', '.aaceccc', '.aaccccc', '.aaaaadd', '.aaaaaad', '.aaacccc', '.aaacccc', '.aaacccc', '.aaacccc', '.aaacccc', '..aaaccc', '..aaaaaa', '.dddd...']
  },
  {
    name: 'mouse',
    background: '#2c2c2e',
    palette: { a: '#aeaeb2', b: '#8e8e93', c: '#ffb98a', d: '#1c1c1e' },
    earRows: 2,
    half: ['.bbb....', '.bcb....', '.bbaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '..aaaaaa', '..aaaccc', '...ccccn', '..aaaccc', '..aaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.bb.aaaa']
  }
];

const ANIMAL_COUNT = ANIMALS.length;
const SEED_RADIX = 36;
const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const SEED_LENGTH = 6;
const MAX_REROLLS = 32;

export type Pixel = { x: number; y: number; fill: string };

export type Frames = { base: Pixel[]; blink: Pixel[]; twitch: Pixel[] };

export type Character = { animal: string; background: string; frames: Frames };

function hashOf(seed: string): number {
  let hash = FNV_OFFSET;
  for (const char of seed) {
    hash = Math.imul(hash ^ char.charCodeAt(0), FNV_PRIME) >>> 0;
  }

  return hash;
}

export const animalOf = (seed: string): Animal => ANIMALS[hashOf(seed) % ANIMAL_COUNT];

export function nextSeed(current: string): string {
  const now = animalOf(current).name;
  let seed = '';
  for (let tries = 0; tries < MAX_REROLLS; tries++) {
    seed = Math.random().toString(SEED_RADIX).slice(2, 2 + SEED_LENGTH);
    if (animalOf(seed).name !== now) {
      return seed;
    }
  }

  return seed;
}

const mirrored = (half: string): string[] => [...half, ...[...half].reverse()];

function gridOf(animal: Animal): string[][] {
  return animal.half.map(mirrored);
}

function twitched(grid: string[][], earRows: number): string[][] {
  return grid.map((row, y) => {
    if (y >= earRows) {
      return row;
    }
    const next = [...row];
    for (let x = 0; x < HALF; x++) {
      next[x] = x + 1 < HALF ? row[x + 1] : EMPTY;
    }

    return next;
  });
}

function pixelsOf(grid: string[][], animal: Animal, blink: boolean): Pixel[] {
  const pixels: Pixel[] = [];
  grid.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell === EMPTY) {
        return;
      }
      if (cell === EYE) {
        pixels.push({ x, y, fill: blink ? animal.palette.b : INK });

        return;
      }
      const fill = cell === NOSE ? INK : animal.palette[cell as keyof Palette];
      pixels.push({ x, y, fill });
    });
  });

  return pixels;
}

export function characterOf(seed: string): Character {
  const animal = animalOf(seed);
  const grid = gridOf(animal);

  return {
    animal: animal.name,
    background: animal.background,
    frames: {
      base: pixelsOf(grid, animal, false),
      blink: pixelsOf(grid, animal, true),
      twitch: pixelsOf(twitched(grid, animal.earRows), animal, false)
    }
  };
}
