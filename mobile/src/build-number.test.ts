import { describe, expect, it } from 'vitest';
// @ts-expect-error plain script without types
import { buildNumber } from '../scripts/build-number.mjs';

describe('buildNumber', () => {
  it('is the local date and time as YYYYMMDDHHmm', () => {
    expect(buildNumber(new Date(2026, 11, 23, 9, 5))).toBe('202612230905');
  });
});
