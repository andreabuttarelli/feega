import type { ShotPair } from './visual-state.svelte';

export const AS_TAKEN = 'taken';

export type Choice = { device: string; theme: string; language: string };

export enum Mode {
  Slide = 'slide',
  Side = 'side'
}

export enum Shown {
  Pictures = 'pictures',
  NoBefore = 'no-before',
  NoPicture = 'no-picture',
  Loading = 'loading'
}

export type View = { kind: Shown.Pictures; before: string; after: string } | { kind: Exclude<Shown, Shown.Pictures> };

const recorded = (choice: Choice): boolean => [choice.device, choice.theme, choice.language].every((value) => value === AS_TAKEN);

export function showFor(choice: Choice, pair: ShotPair | null | undefined): View {
  if (pair === undefined) {
    return { kind: Shown.Loading };
  }
  if (!recorded(choice)) {
    return { kind: Shown.NoBefore };
  }
  if (!pair?.before || !pair.after) {
    return { kind: Shown.NoPicture };
  }

  return { kind: Shown.Pictures, before: pair.before, after: pair.after };
}
