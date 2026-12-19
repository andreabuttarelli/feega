import { describe, expect, it } from 'vitest';
import { platformLabel } from './platform-label';

describe('platformLabel', () => {
  it.each([
    ['darwin', 'macOS'],
    ['win32', 'Windows'],
    ['linux', 'Linux'],
    ['freebsd', 'freebsd'],
    [null, null]
  ])('%s reads as %s', (platform, label) => {
    expect(platformLabel(platform)).toBe(label);
  });
});
