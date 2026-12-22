import { describe, expect, it } from 'vitest';
import { sameHost } from './same-computer';

const host = { hostId: 'h1', hostKey: 'k1', label: 'Mac' };

describe('sameHost', () => {
  it('knows the host by its id or by its key', () => {
    expect(sameHost(host, { ...host })).toBe(true);
    expect(sameHost(host, { hostId: 'h2', hostKey: 'k1', label: 'Other' })).toBe(true);
    expect(sameHost(host, { hostId: 'h1', hostKey: 'k2', label: 'Other' })).toBe(true);
  });

  it('never trusts the name alone', () => {
    expect(sameHost(host, { hostId: 'h2', hostKey: 'k2', label: 'Mac' })).toBe(false);
  });
});
