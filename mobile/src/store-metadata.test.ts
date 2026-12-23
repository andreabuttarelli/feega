import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo;

describe('the strings Apple shows before a permission', () => {
  it('explains the local network connection to the computer', () => {
    expect(app.ios.infoPlist.NSLocalNetworkUsageDescription).toMatch(/computer/);
  });

  it('explains the camera and the photos', () => {
    const plugin = (name: string) => app.plugins.find((entry: unknown) => Array.isArray(entry) && entry[0] === name)[1];

    expect(plugin('expo-camera').cameraPermission).toMatch(/pair/);
    expect(plugin('expo-image-picker').photosPermission).toMatch(/photos/);
  });
});

describe('the privacy manifest matches the App Privacy form', () => {
  const collected = (type: string) => app.ios.privacyManifests.NSPrivacyCollectedDataTypes.find((entry: { NSPrivacyCollectedDataType: string }) => entry.NSPrivacyCollectedDataType === `NSPrivacyCollectedDataType${type}`);
  const purposes = (type: string): string[] => collected(type)?.NSPrivacyCollectedDataTypePurposes ?? [];

  it('declares purchases and ids for analytics and app functionality, as RevenueCat requires', () => {
    for (const type of ['PurchaseHistory', 'UserID']) {
      expect(purposes(type)).toEqual(expect.arrayContaining(['NSPrivacyCollectedDataTypePurposeAnalytics', 'NSPrivacyCollectedDataTypePurposeAppFunctionality']));
    }
  });

  it('declares coarse location, linked and not for tracking', () => {
    expect(collected('CoarseLocation')).toMatchObject({ NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false });
  });

  it('declares messages and pictures that Feega Cloud keeps, linked and not for tracking', () => {
    for (const type of ['OtherUserContent', 'PhotosorVideos']) {
      expect(collected(type)).toMatchObject({ NSPrivacyCollectedDataTypeLinked: true, NSPrivacyCollectedDataTypeTracking: false });
      expect(purposes(type)).toEqual(['NSPrivacyCollectedDataTypePurposeAppFunctionality']);
    }
  });
});
