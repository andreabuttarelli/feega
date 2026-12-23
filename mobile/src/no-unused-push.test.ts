import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('push', () => {
  it('is not linked while no code registers a token', () => {
    const manifest = JSON.parse(readFileSync(`${__dirname}/../package.json`, 'utf8'));

    expect(Object.keys(manifest.dependencies)).not.toContain('expo-notifications');
  });
});
