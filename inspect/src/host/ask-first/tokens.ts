const LATEST_RUNS = 10;
const LARGE_SHARE = 0.25;
const HUNDRED = 100;
const THOUSAND = 1_000;
const TEN_THOUSAND = 10_000;
const MILLION = 1_000_000;
const COARSE_STEP = 5_000;

const nearest = (value: number, step: number): number => Math.max(step, Math.round(value / step) * step);

export function estimateTokens(samples: number[], fallback: number): number {
  const latest = samples.filter((tokens) => Number.isFinite(tokens) && tokens > 0).slice(-LATEST_RUNS);
  if (latest.length === 0) {
    return fallback;
  }
  const sorted = [...latest].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / 2)]!;
}

export function tokensText(tokens: number): string {
  if (tokens >= MILLION) {
    return `${Number((tokens / MILLION).toFixed(1))}M tokens`;
  }
  if (tokens >= TEN_THOUSAND) {
    return `${nearest(tokens, COARSE_STEP) / THOUSAND}k tokens`;
  }
  if (tokens >= THOUSAND) {
    return `${nearest(tokens, THOUSAND) / THOUSAND}k tokens`;
  }

  return `${nearest(tokens, HUNDRED)} tokens`;
}

export function budgetNote(estimate: number, remaining: number | null): string {
  if (remaining === null || remaining <= 0 || estimate / remaining < LARGE_SHARE) {
    return '';
  }

  return ` That is a big part of the ${tokensText(remaining)} left today.`;
}
