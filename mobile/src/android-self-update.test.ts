import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const mobileRoot = resolve(__dirname, '..');
const appJson = JSON.parse(readFileSync(`${mobileRoot}/app.json`, 'utf8')).expo;
const plugin = require(`${mobileRoot}/plugins/android-self-update`);

type Entry = { $: Record<string, string> };
type Application = Entry & { 'meta-data'?: Entry[] };
type Manifest = { manifest: { application: Application[]; 'uses-permission'?: Entry[] } };

const makeManifest = (): Manifest => ({
  manifest: {
    application: [{ $: { 'android:name': '.MainApplication' } }]
  }
});

const UPDATE_URL = 'https://oh.feega.app/download/android/latest.json';

describe('android-self-update plugin', () => {
  it('is registered in app.json', () => {
    expect(appJson.plugins).toContain('./plugins/android-self-update');
  });

  it('adds no install permissions without the update url', () => {
    const manifest = makeManifest();

    plugin.applyUpdateManifest(manifest, {});

    expect(manifest.manifest['uses-permission']).toBeUndefined();
  });

  it('adds both install permissions when the update url is set', () => {
    const manifest = makeManifest();

    plugin.applyUpdateManifest(manifest, { EXPO_PUBLIC_ANDROID_UPDATE_URL: UPDATE_URL });

    const names = manifest.manifest['uses-permission']?.map((entry) => entry.$['android:name']);

    expect(names).toEqual([
      'android.permission.REQUEST_INSTALL_PACKAGES',
      'android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION'
    ]);
  });

  it('does not duplicate permissions when applied twice', () => {
    const manifest = makeManifest();
    const env = { EXPO_PUBLIC_ANDROID_UPDATE_URL: UPDATE_URL };

    plugin.applyUpdateManifest(manifest, env);
    plugin.applyUpdateManifest(manifest, env);

    expect(manifest.manifest['uses-permission']).toHaveLength(2);
  });

  it('applies FEEGA_ANDROID_VERSION_CODE with or without the update url', () => {
    const base = { name: 'Feega', slug: 'feega-mobile', android: { package: 'app.feega.mobile' } };

    const updated = plugin.applyVersionCode(base, { FEEGA_ANDROID_VERSION_CODE: '42' });

    expect(updated.android.versionCode).toBe(42);
  });

  it('keeps existing versionCode when FEEGA_ANDROID_VERSION_CODE is unset', () => {
    const base = { name: 'Feega', slug: 'feega-mobile', android: { versionCode: 7 } };

    expect(plugin.applyVersionCode(base, {}).android.versionCode).toBe(7);
  });

  it('throws on invalid FEEGA_ANDROID_VERSION_CODE', () => {
    const base = { name: 'Feega', slug: 'feega-mobile' };

    for (const bad of ['0', '-1', '1.5', 'abc', ' 5', '9999999999']) {
      expect(() => plugin.applyVersionCode(base, { FEEGA_ANDROID_VERSION_CODE: bad })).toThrow();
    }
  });

  it('writes wait meta-data only when FEEGA_ANDROID_UPDATE_WAIT_SECONDS is set', () => {
    const without = makeManifest();
    plugin.applyUpdateManifest(without, { EXPO_PUBLIC_ANDROID_UPDATE_URL: UPDATE_URL });
    expect(without.manifest.application[0]['meta-data']).toBeUndefined();

    const withWait = makeManifest();
    plugin.applyUpdateManifest(withWait, {
      EXPO_PUBLIC_ANDROID_UPDATE_URL: UPDATE_URL,
      FEEGA_ANDROID_UPDATE_WAIT_SECONDS: '15'
    });
    expect(withWait.manifest.application[0]['meta-data']).toEqual([
      { $: { 'android:name': 'app.feega.update.WAIT_SECONDS', 'android:value': '15' } }
    ]);
  });

  it('throws on invalid FEEGA_ANDROID_UPDATE_WAIT_SECONDS', () => {
    const manifest = makeManifest();

    for (const bad of ['0', '-5', '2.5', 'soon']) {
      expect(() =>
        plugin.applyUpdateManifest(manifest, { FEEGA_ANDROID_UPDATE_WAIT_SECONDS: bad })
      ).toThrow();
    }
  });
});
