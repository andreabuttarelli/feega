import { describe, expect, it } from 'vitest';
import { CloseCode, Retry, retryOf } from './close';

describe('close codes', () => {
  it('a visitor does not reconnect once the session ended', () => {
    expect(retryOf(CloseCode.Closed)).toBe(Retry.No);
  });

  it('a visitor reconnects when the host merely left or the socket dropped', () => {
    expect(retryOf(CloseCode.HostGone)).toBe(Retry.Yes);
    expect(retryOf(CloseCode.GoingAway)).toBe(Retry.Yes);
    expect(retryOf(1006)).toBe(Retry.Yes);
    expect(retryOf(undefined)).toBe(Retry.Yes);
  });
});
