import { describe, expect, it } from 'vitest';
import { wroteFiles } from './design-wrote';

describe('a design in your code', () => {
  it('is not in your code when the import wrote nothing', () => {
    expect(wroteFiles({ count: 0, kinds: [], skipped: [] })).toBe(false);
  });

  it('is in your code when the import wrote tokens', () => {
    expect(wroteFiles({ count: 3, kinds: [], skipped: [] })).toBe(true);
  });
});
