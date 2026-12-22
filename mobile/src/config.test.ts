import { describe, expect, it } from 'vitest';
import { apiBaseOf, PRODUCTION_API, supabaseOf, UNCONFIGURED_SUPABASE_URL } from './config';

describe('supabaseOf', () => {
  it('is configured when the url and key are set', () => {
    expect(supabaseOf('https://x.supabase.co', 'anon')).toEqual({ url: 'https://x.supabase.co', key: 'anon', configured: true });
  });

  it('falls back to an inert client, so the app starts as a demo instead of crashing', () => {
    expect(supabaseOf(undefined, undefined)).toEqual({ url: UNCONFIGURED_SUPABASE_URL, key: 'unconfigured', configured: false });
    expect(supabaseOf('  ', 'anon').configured).toBe(false);
  });
});

describe('apiBaseOf', () => {
  it('uses production when EXPO_PUBLIC_API_URL is not set', () => {
    expect(apiBaseOf(undefined)).toBe(PRODUCTION_API);
    expect(apiBaseOf('  ')).toBe(PRODUCTION_API);
  });

  it('uses the web app named by EXPO_PUBLIC_API_URL, without a trailing slash', () => {
    expect(apiBaseOf('http://localhost:5173/')).toBe('http://localhost:5173');
  });
});
