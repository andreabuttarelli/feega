import { describe, expect, it } from 'vitest';
import { isCallback, redirectFor, Runtime } from './redirect';

const where = { origin: 'http://localhost:8081', expoUrl: 'exp://192.168.1.130:8081/--/auth/callback' };

describe('redirectFor', () => {
  it('returns to the page itself on the web', () => {
    expect(redirectFor(Runtime.Web, where)).toBe('http://localhost:8081/auth/callback');
  });

  it('returns through Expo Go, which cannot register a scheme', () => {
    expect(redirectFor(Runtime.ExpoGo, where)).toBe('exp://192.168.1.130:8081/--/auth/callback');
  });

  it('uses its own scheme in a dev or standalone build, never the desktop one', () => {
    expect(redirectFor(Runtime.Own, where)).toBe('feega-mobile://auth/callback');
    expect(redirectFor(Runtime.Own, where)).not.toMatch(/^feega:\/\//);
  });
});

describe('isCallback', () => {
  it('recognises the link it asked for, with its code', () => {
    expect(isCallback('feega-mobile://auth/callback?code=abc', 'feega-mobile://auth/callback')).toBe(true);
  });

  it('ignores any other link, the desktop scheme included', () => {
    expect(isCallback('feega://auth/callback?code=abc', 'feega-mobile://auth/callback')).toBe(false);
    expect(isCallback('feega-mobile://pair?host=h', 'feega-mobile://auth/callback')).toBe(false);
  });
});
