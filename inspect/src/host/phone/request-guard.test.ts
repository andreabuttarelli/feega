import { describe, expect, it } from 'vitest';
import { phoneRequestRefused } from './request-guard';

const NAMES = ['ada-mac.local'];
const refused = (headers: { host?: string; origin?: string }) => phoneRequestRefused(headers, 47633, NAMES);

describe('who may talk to the phone listener', () => {
  it('lets a native app reach it by address or by its mDNS name', () => {
    expect(refused({ host: '192.168.1.20:47633' })).toBe(false);
    expect(refused({ host: 'ada-mac.local:47633' })).toBe(false);
    expect(refused({ host: 'ADA-MAC.local:47633' })).toBe(false);
  });

  it('refuses any request that comes from a web page', () => {
    expect(refused({ host: '192.168.1.20:47633', origin: 'http://evil.test' })).toBe(true);
    expect(refused({ host: '192.168.1.20:47633', origin: 'null' })).toBe(true);
    expect(refused({ host: '192.168.1.20:47633', origin: 'http://192.168.1.20:80' })).toBe(true);
    expect(refused({ host: '192.168.1.20:47633', origin: 'https://192.168.1.20:47633' })).toBe(true);
  });

  it('lets iOS apps in, which always name this listener as their own origin', () => {
    expect(refused({ host: '192.168.1.20:47633', origin: 'http://192.168.1.20:47633' })).toBe(false);
    expect(refused({ host: 'ada-mac.local:47633', origin: 'http://ada-mac.local:47633' })).toBe(false);
  });

  it('refuses a name that rebinds to this computer', () => {
    expect(refused({ host: 'evil.test:47633' })).toBe(true);
    expect(refused({ host: 'evil.test' })).toBe(true);
    expect(refused({})).toBe(true);
  });

  it('refuses another port', () => {
    expect(refused({ host: '192.168.1.20:80' })).toBe(true);
  });
});
