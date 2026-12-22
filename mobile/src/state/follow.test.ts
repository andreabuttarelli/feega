import { describe, expect, it } from 'vitest';
import { follows } from './follow';

describe('follows', () => {
  it('keeps following when the thumb is at the end', () => {
    expect(follows({ offset: 900, content: 1500, viewport: 600 })).toBe(true);
  });

  it('stops following once the reader scrolled up', () => {
    expect(follows({ offset: 300, content: 1500, viewport: 600 })).toBe(false);
  });

  it('follows a short thread', () => {
    expect(follows({ offset: 0, content: 200, viewport: 600 })).toBe(true);
  });
});
