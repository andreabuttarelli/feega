import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ios = JSON.parse(readFileSync(`${__dirname}/../app.json`, 'utf8')).expo.ios;

describe('app.json ios', () => {
  it('is iPhone only in version 1', () => {
    expect(ios.supportsTablet).toBe(false);
  });

  it('leaves the export compliance answer to App Store Connect', () => {
    expect(ios.infoPlist).not.toHaveProperty('ITSAppUsesNonExemptEncryption');
  });
});
