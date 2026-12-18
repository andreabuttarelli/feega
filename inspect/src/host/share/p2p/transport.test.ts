import { describe, expect, it } from 'vitest';
import { Transport, shareActionOf } from './transport';

describe('share telemetry action', () => {
  it('names a verified direct channel share_p2p', () => {
    expect(shareActionOf(Transport.P2p)).toBe('share_p2p');
  });

  it('names a visitor falling back to the relay share_fallback', () => {
    expect(shareActionOf(Transport.Fallback)).toBe('share_fallback');
  });
});
