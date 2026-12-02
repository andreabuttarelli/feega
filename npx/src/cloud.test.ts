import { describe, expect, it } from 'vitest';
import { relayUrlOf } from './cloud';

describe('relayUrlOf', () => {
  it('uses the public relay unless FEEGA_RELAY_URL says otherwise', () => {
    expect(relayUrlOf({})).toBe('wss://relay.feega.link/host');
    expect(relayUrlOf({ FEEGA_RELAY_URL: 'wss://relay.example.test/host' })).toBe('wss://relay.example.test/host');
  });
});
