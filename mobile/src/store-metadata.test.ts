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
