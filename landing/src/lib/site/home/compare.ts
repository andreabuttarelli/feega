export interface CompareStat {
  readonly above: string;
  readonly headline: string;
  readonly below: string;
}

export const COMPARE_STATS: readonly CompareStat[] = [
  { above: 'up to', headline: '2× faster\nUI edits', below: 'than re-prompting your agent for every detail' },
  { above: 'up to', headline: '10× better design', below: 'than fixing the UI by prompt alone' },
];
