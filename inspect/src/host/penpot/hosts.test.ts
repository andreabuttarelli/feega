import { describe, expect, it } from 'vitest';
import { memoryTrustedHosts, Standing, standingOf } from './hosts';

const standing = (base: string, confirmed: string[] = []) => standingOf(base, memoryTrustedHosts(confirmed));

describe('where a Penpot token may go', () => {
  it('trusts the Penpot service without asking', () => {
    expect(standing('https://design.penpot.app')).toBe(Standing.Official);
  });

  it('trusts a host the person confirmed', () => {
    expect(standing('https://penpot.acme.test', ['https://penpot.acme.test'])).toBe(Standing.Confirmed);
  });

  it.each(['https://penpot.acme.test', 'https://design.penpot.app.evil.test', 'https://design.penpot.app:8443', 'https://design.penpot.app/penpot', 'https://evil.test/design.penpot.app'])('asks before %s', (base) => {
    expect(standing(base)).toBe(Standing.Unconfirmed);
  });

  it.each(['http://localhost:9001', 'http://127.0.0.1:9001', 'http://[::1]:9001', 'http://10.0.0.4', 'http://172.16.3.1', 'http://172.31.255.255', 'http://192.168.1.20:9001', 'http://penpot.local'])('allows plain http to the private host %s once confirmed', (base) => {
    expect(standing(base)).toBe(Standing.Unconfirmed);
    expect(standing(base, [base])).toBe(Standing.Confirmed);
  });

  it.each(['http://penpot.acme.test', 'http://design.penpot.app', 'http://172.32.0.1', 'http://192.169.0.1', 'http://11.0.0.1', 'http://localhost.evil.test'])('never sends a token over plain http to %s, even confirmed', (base) => {
    expect(standing(base, [base])).toBe(Standing.Insecure);
  });
});
