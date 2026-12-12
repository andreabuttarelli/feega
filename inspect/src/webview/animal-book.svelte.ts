import { assignAnimals } from './pixel-animals';

export function animalBookOf() {
  let lineup = $state.raw<Record<string, number>>({});

  return {
    assign(seeds: string[]) {
      const indexes = assignAnimals(seeds);
      lineup = Object.fromEntries(seeds.map((seed, at) => [seed, indexes[at]]).reverse());
    },
    indexOf: (seed: string): number | undefined => lineup[seed]
  };
}

export const animalBook = animalBookOf();
