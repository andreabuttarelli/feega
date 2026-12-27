import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const mobileRoot = resolve(__dirname, '..');
const expo = JSON.parse(readFileSync(`${mobileRoot}/app.json`, 'utf8')).expo;
const ios = expo.ios;
const android = expo.android;
const pkg = JSON.parse(readFileSync(`${mobileRoot}/package.json`, 'utf8'));
const eas = JSON.parse(readFileSync(`${mobileRoot}/eas.json`, 'utf8'));

describe('app.json ios', () => {
  it('runs on iPad and the Mac window, turning every way and resizing freely', () => {
    expect(ios.supportsTablet).toBe(true);
    expect(expo.orientation).toBe('default');
    expect(ios.requireFullScreen).toBeUndefined();
    expect(ios.infoPlist.UIRequiresFullScreen).toBeUndefined();
  });

  it('declares that the app uses only the encryption built into iOS', () => {
    expect(ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it('opens the pair link from the iPhone Camera in the app', () => {
    expect(ios.associatedDomains).toEqual(['applinks:oh.feega.app']);
  });
});

describe('app.json android', () => {
  it('declares the Android package and adaptive icon', () => {
    expect(android.package).toBe('app.feega.mobile');
    expect(android.adaptiveIcon).toEqual({
      foregroundImage: './assets/icon.png',
      backgroundColor: '#181818'
    });
    expect(existsSync(resolve(mobileRoot, android.adaptiveIcon.foregroundImage))).toBe(true);
  });

  it('verifies oh.feega.app links as Android App Links', () => {
    expect(android.intentFilters).toContainEqual({
      autoVerify: true,
      action: 'VIEW',
      data: [{ scheme: 'https', host: 'oh.feega.app' }],
      category: ['BROWSABLE', 'DEFAULT']
    });
  });

  it('resizes for the soft keyboard and styles the status bar dark', () => {
    expect(android.softwareKeyboardLayoutMode).toBe('resize');
    expect(expo.androidStatusBar).toEqual({
      backgroundColor: '#181818',
      barStyle: 'light-content'
    });
  });

  it('enables cleartext LAN traffic through the Android manifest plugin', async () => {
    expect(expo.plugins).toContain('./plugins/android-cleartext');

    const plugin = require(`${mobileRoot}/plugins/android-cleartext`);
    const manifest = { manifest: { application: [{ $: { 'android:name': '.MainApplication' } }] } };
    const configured = plugin({ name: 'Feega', slug: 'feega-mobile' });
    const result = await configured.mods.android.manifest({ modResults: manifest });

    expect(result.modResults.manifest.application[0].$['android:usesCleartextTraffic']).toBe('true');
  });
});

describe('package.json android runtime dependencies', () => {
  it('ships @noble crypto packages in dependencies instead of devDependencies', () => {
    for (const name of ['@noble/ciphers', '@noble/curves', '@noble/hashes']) {
      expect(pkg.dependencies).toHaveProperty(name);
      expect(pkg.devDependencies).not.toHaveProperty(name);
    }
  });
});

describe('eas.json android profiles', () => {
  it('builds an internal APK for preview and an AAB for production', () => {
    expect(eas.build.preview).toMatchObject({
      distribution: 'internal',
      android: { buildType: 'apk' }
    });
    expect(eas.build.production.android).toEqual({ buildType: 'app-bundle' });
    expect(eas.submit.production.android).toEqual({ track: 'internal' });
  });
});
