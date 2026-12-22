export const MAX_WRITES_PER_MINUTE = 30;
const MINUTE_MS = 60_000;

export type Limiter = { take: (id: string) => boolean };

export function rateLimit(now: () => number, max = MAX_WRITES_PER_MINUTE, windowMs = MINUTE_MS): Limiter {
  const hits = new Map<string, number[]>();

  return {
    take(id) {
      const at = now();
      const recent = (hits.get(id) ?? []).filter((hit) => at - hit < windowMs);
      if (recent.length >= max) {
        hits.set(id, recent);

        return false;
      }
      hits.set(id, [...recent, at]);

      return true;
    }
  };
}
