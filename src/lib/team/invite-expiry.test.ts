import { describe, expect, it } from 'vitest';
import { Expiry, expiryOf } from './invite-expiry';

const NOW = new Date('2026-12-03T12:00:00Z');

describe('invite expiry', () => {
  it('is expired once the date has passed', () => {
    expect(expiryOf('2026-12-03T11:59:59Z', NOW)).toEqual({ kind: Expiry.Expired, days: 0 });
  });

  it('is today within the last 24 hours', () => {
    expect(expiryOf('2026-12-04T11:00:00Z', NOW)).toEqual({ kind: Expiry.Today, days: 0 });
  });

  it('counts whole days left, rounding up', () => {
    expect(expiryOf('2026-12-10T11:00:00Z', NOW)).toEqual({ kind: Expiry.Days, days: 7 });
    expect(expiryOf('2026-12-05T13:00:00Z', NOW)).toEqual({ kind: Expiry.Days, days: 3 });
  });

  it('shows nothing when the invite has no expiry', () => {
    expect(expiryOf(undefined, NOW)).toEqual({ kind: Expiry.None, days: 0 });
    expect(expiryOf(null, NOW)).toEqual({ kind: Expiry.None, days: 0 });
    expect(expiryOf('not a date', NOW)).toEqual({ kind: Expiry.None, days: 0 });
  });
});
