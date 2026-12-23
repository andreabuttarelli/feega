export enum Expiry {
  Expired = 'expired',
  Today = 'today',
  Days = 'days',
  None = 'none'
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function expiryOf(expiresAt: string | null | undefined, now: Date): { kind: Expiry; days: number } {
  const left = Date.parse(expiresAt ?? '') - now.getTime();
  if (Number.isNaN(left)) {
    return { kind: Expiry.None, days: 0 };
  }
  if (left <= 0) {
    return { kind: Expiry.Expired, days: 0 };
  }
  if (left <= DAY_MS) {
    return { kind: Expiry.Today, days: 0 };
  }
  return { kind: Expiry.Days, days: Math.ceil(left / DAY_MS) };
}
