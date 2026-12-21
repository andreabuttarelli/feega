import { describe, expect, it } from 'vitest';
import { ALLOWED_HOSTS_ENV, rejectsRequest, type GuardedRequest } from './local-guard';

const PORT = 4321;

const request = (over: Partial<GuardedRequest> = {}): GuardedRequest => ({ method: 'GET', upgrade: false, headers: { host: `127.0.0.1:${PORT}` }, ...over });

describe('rejectsRequest, the host check', () => {
  it.each([`127.0.0.1:${PORT}`, `localhost:${PORT}`, `[::1]:${PORT}`, `LOCALHOST:${PORT}`])('lets %s in', (host) => {
    expect(rejectsRequest(request({ headers: { host } }), PORT, {})).toBe(false);
  });

  it.each([`evil.example:${PORT}`, `evil.example`, `127.0.0.1.evil.example:${PORT}`, `127.0.0.1:9999`, ''])('rejects %s', (host) => {
    expect(rejectsRequest(request({ headers: { host } }), PORT, {})).toBe(true);
  });

  it('rejects a request with no host', () => {
    expect(rejectsRequest(request({ headers: {} }), PORT, {})).toBe(true);
  });

  it('lets in a host named on purpose', () => {
    const env = { [ALLOWED_HOSTS_ENV]: 'box.example, other.example:8080' };

    expect(rejectsRequest(request({ headers: { host: 'box.example' } }), PORT, env)).toBe(false);
    expect(rejectsRequest(request({ headers: { host: 'other.example:8080' } }), PORT, env)).toBe(false);
    expect(rejectsRequest(request({ headers: { host: 'third.example' } }), PORT, env)).toBe(true);
  });
});

describe('rejectsRequest, the origin check', () => {
  const own = `http://localhost:${PORT}`;
  const headers = (origin: string) => ({ host: `localhost:${PORT}`, origin });

  it('rejects a foreign origin on a state-changing request', () => {
    expect(rejectsRequest(request({ method: 'POST', headers: headers('https://attacker.example') }), PORT, {})).toBe(true);
    expect(rejectsRequest(request({ method: 'DELETE', headers: headers('null') }), PORT, {})).toBe(true);
  });

  it('rejects a foreign origin on a socket upgrade', () => {
    expect(rejectsRequest(request({ upgrade: true, headers: headers('https://attacker.example') }), PORT, {})).toBe(true);
  });

  it('lets the own origin and a request with no origin through', () => {
    expect(rejectsRequest(request({ method: 'POST', headers: headers(own) }), PORT, {})).toBe(false);
    expect(rejectsRequest(request({ method: 'POST' }), PORT, {})).toBe(false);
    expect(rejectsRequest(request({ upgrade: true }), PORT, {})).toBe(false);
  });

  it('does not judge the origin of a plain read', () => {
    expect(rejectsRequest(request({ headers: headers('https://attacker.example') }), PORT, {})).toBe(false);
  });
});
