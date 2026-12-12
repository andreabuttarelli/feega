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

type Animal = { name: string; background: string; palette: Palette; flap: [number, number]; half: string[] };

export const ANIMALS: Animal[] = [
  {
    name: 'fox',
    background: '#2c2c2e',
    palette: { a: '#ff7a2f', b: '#c2410c', c: '#fff1e6', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['..db....', '.daab...', '.daaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.accaaac', '.acccccc', '..cccccn', '...ccccc', '..aaaccc', '.aaaaccc', '.aaaaccc', '.aaaaaaa', '.bbaaaaa', '..bb....']
  },
  {
    name: 'owl',
    background: '#1c1c1e',
    palette: { a: '#8e8e93', b: '#636366', c: '#e5e5ea', d: '#ff8a3d' },
    flap: [0, 2],
    half: ['.bb.....', '.bab....', '.baaaaaa', '.aaaaaaa', '.accccaa', '.accecaa', '.accccad', '.aaaaadd', '.aaccccc', '.aacbcbc', '.aaccccc', '.aacbcbc', '.aaacccc', '..aaaaaa', '..dd.aaa', '..dd....']
  },
  {
    name: 'cat',
    background: '#3a3a3c',
    palette: { a: '#ffa04d', b: '#e0701f', c: '#fff3e0', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.d......', '.dad....', '.daaaaaa', '.aaaabaa', '.aaeaaaa', '.aaaaaaa', '.acccccn', '..cccccc', '...ccccc', '..aaaaaa', '.aaaaaaa', '.aabaaba', '.aaaaaaa', '.aaaaaaa', '.cc.aaaa', '.cc.....']
  },
  {
    name: 'bear',
    background: '#2c2c2e',
    palette: { a: '#c76a2b', b: '#7c3a14', c: '#f1d9bf', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.bbb....', '.bab....', '.baaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.aaaaccc', '.aaacccc', '.aaaaccn', '..aaaccc', '..aaaaaa', '.aaaaaaa', '.aaaaccc', '.aaaaccc', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'rabbit',
    background: '#3a3a3c',
    palette: { a: '#ececf1', b: '#aeaeb2', c: '#ffb98a', d: '#1c1c1e' },
    flap: [0, 4],
    half: ['..bbb...', '..bcb...', '..bcb...', '..bcb...', '..baaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.aaaaaan', '..aaaaaa', '..aaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'frog',
    background: '#1c1c1e',
    palette: { a: '#0a84ff', b: '#0a4fa8', c: '#a9d1ff', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.ccc....', '.cec....', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.abaaaaa', '.aaaaaaa', '.abbbbbb', '.aaaaaaa', '..aaaccc', '.aaacccc', '.aaacccc', '.aaaaccc', 'aaaaaaaa', 'aa.aaaaa']
  },
  {
    name: 'penguin',
    background: '#3a3a3c',
    palette: { a: '#2c2c2e', b: '#48484a', c: '#f2f2f7', d: '#ff8a3d' },
    flap: [8, 13],
    half: ['...aaaaa', '..aaaaaa', '.aaaaaaa', '.aaccccc', '.aaceccc', '.aaccccc', '.aaaaadd', '.aaaaaad', '.aaacccc', '.aaacccc', '.aaacccc', '.aaacccc', '.aaacccc', '..aaaccc', '..aaaaaa', '.dddd...']
  },
  {
    name: 'mouse',
    background: '#2c2c2e',
    palette: { a: '#aeaeb2', b: '#8e8e93', c: '#ffb98a', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.bbb....', '.bcb....', '.bbaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '..aaaaaa', '..aaaccc', '...ccccn', '..aaaccc', '..aaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'deer',
    background: '#3a3a3c',
    palette: { a: '#d99a5b', b: '#8a5a2b', c: '#f4e3cf', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.b.b....', '.bbb....', '..baaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '..aaaccc', '..aaaccc', '...aaccn', '...aaccc', '...aaaaa', '..aaaaaa', '..aaaccc', '..aaaaaa', '..aaaaaa', '..bb.aaa']
  },
  {
    name: 'hedgehog',
    background: '#2c2c2e',
    palette: { a: '#8e8e93', b: '#48484a', c: '#f1d9bf', d: '#1c1c1e' },
    flap: [14, 15],
    half: ['........', '...bbbbb', '..bababa', '.bbbbbbb', '.bababab', '.bbbcccc', '.bbccecc', '.bbccccc', '.bbbcccn', '.bbbbccc', '.bababab', '.bbbbbbb', '..bbbbbb', '..bababa', '..cc.bbb', '........']
  },
  {
    name: 'raccoon',
    background: '#1c1c1e',
    palette: { a: '#8e8e93', b: '#48484a', c: '#e5e5ea', d: '#1c1c1e' },
    flap: [0, 2],
    half: ['.aa.....', '.aaa....', '.aaaaaaa', '.aaaaaaa', '.abbbbaa', '.bbcebaa', '.abbbbcc', '..aaaccc', '..aaaccn', '...aaccc', '..aaaaaa', '.aaaaaaa', '.aabaaba', '.aaaaaaa', '.aaaaaaa', '.bb.aaaa']
  },
  {
    name: 'duck',
    background: '#3a3a3c',
    palette: { a: '#f2f2f7', b: '#aeaeb2', c: '#ffb35c', d: '#ff7a2f' },
    flap: [10, 13],
    half: ['........', '...aaaaa', '..aaaaaa', '.aaaaaaa', '.aaeaaaa', '.aaaaaaa', '.aaaaddd', '..aaaddd', '..aaaaaa', '..aaaaaa', '.aaaaaaa', '.abbaaaa', '.abbaaaa', '.aaaaaaa', '..aaaaaa', '..dd....']
  }
];

const ANIMAL_COUNT = ANIMALS.length;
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

const mirrored = (half: string): string[] => [...half, ...[...half].reverse()];

function gridOf(animal: Animal): string[][] {
  return animal.half.map(mirrored);
}

function flapped(grid: string[][], [from, to]: [number, number]): string[][] {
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

const lidOf = (row: string[], x: number, animal: Animal): string => {
  const near = [row[x - 1], row[x + 1]].find((cell) => cell && cell !== EYE && cell !== EMPTY && cell !== NOSE) ?? 'a';

  return animal.palette[near as keyof Palette];
};

function pixelsOf(grid: string[][], animal: Animal, blink: boolean): Pixel[] {
  const pixels: Pixel[] = [];
  grid.forEach((row, y) => {
    row.forEach((cell, x) => {
      if (cell === EMPTY) {
        return;
      }
      if (cell === EYE) {
        pixels.push({ x, y, fill: blink ? lidOf(row, x, animal) : INK });

        return;
      }
      const fill = cell === NOSE ? INK : animal.palette[cell as keyof Palette];
      pixels.push({ x, y, fill });
    });
  });

  return pixels;
}

export function characterOf(seed: string, index: number = homeOf(seed)): Character {
  const animal = ANIMALS[index];
  const grid = gridOf(animal);

  return {
    animal: animal.name,
    background: animal.background,
    frames: {
      base: pixelsOf(grid, animal, false),
      blink: pixelsOf(grid, animal, true),
      flap: pixelsOf(flapped(grid, animal.flap), animal, false)
    }
  };
}
