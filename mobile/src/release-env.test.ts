import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const { checkReleaseEnv, missingPublicEnv } = createRequire(__filename)(path.resolve(__dirname, '../scripts/release-env.cjs'));

const FULL = { EXPO_PUBLIC_SUPABASE_URL: 'https://x.test', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'anon', EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_key' };
const RELEASE_BUNDLE = ['node', 'expo', 'export:embed', '--platform', 'ios', '--dev', 'false'];

describe('missingPublicEnv', () => {
  it('names every value that is absent or blank', () => {
    expect(missingPublicEnv({ ...FULL, EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_REVENUECAT_IOS_KEY: '  ' })).toEqual(['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_REVENUECAT_IOS_KEY']);
  });

  it('is empty when all are set', () => {
    expect(missingPublicEnv(FULL)).toEqual([]);
  });
});

describe('checkReleaseEnv', () => {
  it('fails the bundling of a Release build with the name of the missing value', () => {
    expect(() => checkReleaseEnv(RELEASE_BUNDLE, { ...FULL, EXPO_PUBLIC_SUPABASE_ANON_KEY: undefined })).toThrow(/EXPO_PUBLIC_SUPABASE_ANON_KEY/);
  });

  it('lets a complete Release build through', () => {
    expect(() => checkReleaseEnv(RELEASE_BUNDLE, FULL)).not.toThrow();
  });

  it('asks an Android build for the account values and not for the iPhone purchases key', () => {
    const android = RELEASE_BUNDLE.map((word) => (word === 'ios' ? 'android' : word));
    const { EXPO_PUBLIC_REVENUECAT_IOS_KEY: _iphoneOnly, ...account } = FULL;

    expect(() => checkReleaseEnv(android, account)).not.toThrow();
    expect(() => checkReleaseEnv(android, {})).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
  });

  it('keeps the fallback for the dev server, a development bundle and the web export', () => {
    expect(() => checkReleaseEnv(['node', 'expo', 'start'], {})).not.toThrow();
    expect(() => checkReleaseEnv(['node', 'expo', 'export:embed', '--platform', 'ios', '--dev', 'true'], {})).not.toThrow();
    expect(() => checkReleaseEnv(['node', 'expo', 'export', '--platform', 'web'], {})).not.toThrow();
  });
});
