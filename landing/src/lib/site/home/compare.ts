export interface CompareRow {
  readonly topic: string;
  readonly prompt: string;
  readonly feega: string;
  readonly promptLevel: number;
}

export const COMPARE_ROWS: readonly CompareRow[] = [
  { topic: 'speed', prompt: 'slow, trial and error', feega: 'just click & edit', promptLevel: 0.3 },
  { topic: 'design quality', prompt: 'approximate', feega: 'pixel exact, uses your tokens', promptLevel: 0.4 },
];
