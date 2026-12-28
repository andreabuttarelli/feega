const MIN_SAMPLES = 5;
const MINUTE_MS = 60_000;
const SHORT_WAIT_MINUTES = 1;

const medianOf = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
};

export function timeLeft(measuredMs: number[], cardsLeft: number): string | null {
  if (measuredMs.length < MIN_SAMPLES || cardsLeft <= 0) {
    return null;
  }

  const minutes = Math.ceil((medianOf(measuredMs) * cardsLeft) / MINUTE_MS);

  return minutes <= SHORT_WAIT_MINUTES ? 'about a minute' : `about ${minutes} minutes`;
}
