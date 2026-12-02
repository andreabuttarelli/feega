export interface CompareStat {
  readonly above: string;
  readonly headline: string;
  readonly below: string;
}

export const COMPARE_STATS: readonly CompareStat[] = [
  { above: 'no more re-prompting', headline: 'click & edit', below: 'every detail, straight in your code' },
  { above: 'every edit', headline: 'pixel exact', below: 'with your own design tokens' },
];
