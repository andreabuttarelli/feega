export interface CompareRow {
  readonly topic: string;
  readonly prompt: string;
  readonly feega: string;
  readonly promptLevel: number;
}

export const COMPARE_ROWS: readonly CompareRow[] = [
  { topic: 'speed on details', prompt: 'slow, trial and error', feega: 'instant', promptLevel: 0.3 },
  { topic: 'precision', prompt: 'approximate', feega: 'pixel exact', promptLevel: 0.45 },
  { topic: 'design system consistency', prompt: 'needs checking', feega: 'uses your tokens', promptLevel: 0.4 },
  { topic: 'token cost', prompt: 'grows with every prompt', feega: 'zero for visual edits', promptLevel: 0.25 },
];
