import { describe, expect, it } from 'vitest';
import { atBottom } from './follow-bottom';

const box = (scrollTop: number, clientHeight = 500, scrollHeight = 2000) => ({ scrollTop, clientHeight, scrollHeight });

describe('following the newest message', () => {
  it('follows when the reader is at the bottom or close to it', () => {
    expect(atBottom(box(1500))).toBe(true);
    expect(atBottom(box(1450))).toBe(true);
  });

  it('stays put when the reader scrolled up to read', () => {
    expect(atBottom(box(600))).toBe(false);
  });
});
