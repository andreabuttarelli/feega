import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGES_SHARE, clampShare, maxPagesPx, minPagesPx } from './split';

describe('pages and layers split', () => {
  it('keeps at least two page rows visible', () => {
    expect(clampShare(0, 600) * 600).toBeGreaterThanOrEqual(minPagesPx());
  });

  it('keeps the layers section usable', () => {
    expect(clampShare(1, 600) * 600).toBeLessThanOrEqual(maxPagesPx(600));
  });

  it('falls back to the default before the bar is measured', () => {
    expect(clampShare(0.9, 0)).toBe(DEFAULT_PAGES_SHARE);
  });
});
