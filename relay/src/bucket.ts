const MS_PER_SECOND = 1000;

export type Bucket = { tokens: number; at: number };

export function takeToken(bucket: Bucket | undefined, now: number, burst: number, perSecond: number): { allowed: boolean; bucket: Bucket } {
  const held = bucket ?? { tokens: burst, at: now };
  const refilled = Math.min(burst, held.tokens + ((now - held.at) / MS_PER_SECOND) * perSecond);

  return refilled >= 1 ? { allowed: true, bucket: { tokens: refilled - 1, at: now } } : { allowed: false, bucket: { tokens: refilled, at: now } };
}
