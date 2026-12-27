import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPLE, GOOGLE, deleteWarningOf, inAppStorefront, storefrontOf } from './storefront-of';

describe('storefrontOf', () => {
  it('returns Google Play details on Android', () => {
    expect(storefrontOf('android')).toEqual(GOOGLE);
    expect(storefrontOf('android').subscriptions).toBe('https://play.google.com/store/account/subscriptions');
  });

  it('returns Apple details on iOS', () => {
    expect(storefrontOf('ios')).toEqual(APPLE);
    expect(storefrontOf('ios').subscriptions).toBe('https://apps.apple.com/account/subscriptions');
  });
});

describe('inAppStorefront', () => {
  it('returns the matching mobile storefront on Android and iOS and null on web', () => {
    expect(inAppStorefront('android')).toEqual(GOOGLE);
    expect(inAppStorefront('ios')).toEqual(APPLE);
    expect(inAppStorefront('web')).toBeNull();
  });
});

describe('deleteWarningOf', () => {
  it('directs Android users to Google Play subscriptions', () => {
    expect(deleteWarningOf(GOOGLE)).toContain('your Google Play subscriptions');
  });

  it('directs iOS users to Apple subscriptions', () => {
    expect(deleteWarningOf(APPLE)).toContain('your Apple subscriptions');
  });
});

describe('delete-account screen', () => {
  it('uses STOREFRONT instead of hardcoding Apple subscriptions', () => {
    const source = readFileSync(resolve(__dirname, '../../app/delete-account.tsx'), 'utf8');

    expect(source).toContain('STOREFRONT');
    expect(source).not.toContain("Platform.OS === 'ios'");
    expect(source).not.toContain('apps.apple.com');
  });
});
