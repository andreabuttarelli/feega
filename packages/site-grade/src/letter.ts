const LETTERS: readonly { from: number; letter: string }[] = [
  { from: 90, letter: 'A' },
  { from: 80, letter: 'B' },
  { from: 70, letter: 'C' },
  { from: 60, letter: 'D' },
  { from: 0, letter: 'F' }
];

export const letterOf = (score: number): string => LETTERS.find((l) => score >= l.from)?.letter ?? 'F';
