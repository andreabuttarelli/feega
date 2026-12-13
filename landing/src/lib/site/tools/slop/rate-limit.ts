export type RateLimiter = {
  take(key: string): { allowed: boolean; retryAfterSec: number };
  size(): number;
};

type Options = { limit: number; windowMs: number; now?: () => number; maxKeys?: number };

const DEFAULT_MAX_KEYS = 5000;
const MS_PER_SECOND = 1000;

export function createRateLimiter({ limit, windowMs, now = Date.now, maxKeys = DEFAULT_MAX_KEYS }: Options): RateLimiter {
  const seen = new Map<string, number[]>();

  const sweep = (at: number) => {
    for (const [key, stamps] of seen) {
      if (stamps.every((t) => at - t >= windowMs)) {
        seen.delete(key);
      }
    }
  };

  return {
    take(key) {
      const at = now();
      const recent = (seen.get(key) ?? []).filter((t) => at - t < windowMs);

      if (recent.length >= limit) {
        seen.set(key, recent);
        return { allowed: false, retryAfterSec: Math.ceil((recent[0] + windowMs - at) / MS_PER_SECOND) };
      }

      seen.set(key, [...recent, at]);

      if (seen.size > maxKeys) {
        sweep(at);
      }

      return { allowed: true, retryAfterSec: 0 };
    },
    size: () => seen.size
  };
}
