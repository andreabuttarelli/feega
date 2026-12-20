import { describe, expect, it } from 'vitest';
import { apiBaseOf, PRODUCTION_API } from './config';

describe('apiBaseOf', () => {
  it('uses production when EXPO_PUBLIC_API_URL is not set', () => {
    expect(apiBaseOf(undefined)).toBe(PRODUCTION_API);
    expect(apiBaseOf('  ')).toBe(PRODUCTION_API);
  });

  it('uses the web app named by EXPO_PUBLIC_API_URL, without a trailing slash', () => {
    expect(apiBaseOf('http://localhost:5173/')).toBe('http://localhost:5173');
  });
});
