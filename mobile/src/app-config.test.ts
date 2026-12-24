import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ios = JSON.parse(readFileSync(`${__dirname}/../app.json`, 'utf8')).expo.ios;

describe('app.json ios', () => {
  it('is iPhone only in version 1', () => {
    expect(ios.supportsTablet).toBe(false);
  });

  it('declares that the app uses only the encryption built into iOS', () => {
    expect(ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it('opens the pair link from the iPhone Camera in the app', () => {
    expect(ios.associatedDomains).toEqual(['applinks:oh.feega.app']);
  });
});
