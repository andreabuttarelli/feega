import { describe, expect, it } from 'vitest';
import { anchorOf, follows, jumpShown, nextFollowing } from './follow';

describe('nextFollowing', () => {
  const atEnd = { offset: 900, content: 1500, viewport: 600 };
  const up = { offset: 300, content: 1500, viewport: 600 };
  const lagging = { offset: 700, content: 1500, viewport: 600 };

  it('stops following when the thumb drags up', () => {
    expect(nextFollowing({ before: true, scroll: up, dragging: true })).toBe(false);
  });

  it('keeps following while the end scrolls to catch up with new text', () => {
    expect(nextFollowing({ before: true, scroll: lagging, dragging: false })).toBe(true);
  });

  it('follows again when the thumb drags back to the end', () => {
    expect(nextFollowing({ before: false, scroll: atEnd, dragging: true })).toBe(true);
  });

  it('stays put while a reader who scrolled up lets the text grow', () => {
    expect(nextFollowing({ before: false, scroll: up, dragging: false })).toBe(false);
  });

  it('follows again when a flick coasts to the end', () => {
    expect(nextFollowing({ before: false, scroll: atEnd, dragging: false })).toBe(true);
  });
});

describe('the jump to latest button', () => {
  it('shows when the reader is away from the end', () => {
    expect(jumpShown({ following: false, rows: 3 })).toBe(true);
  });

  it('hides when following', () => {
    expect(jumpShown({ following: true, rows: 3 })).toBe(false);
  });

  it('hides in an empty chat', () => {
    expect(jumpShown({ following: false, rows: 0 })).toBe(false);
  });
});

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

describe('what keeps its place when older messages arrive', () => {
  it('leaves a followed chat free, so it opens at the end', () => {
    expect(anchorOf({ away: false })).toBeUndefined();
  });

  it('holds the reader in place once they scrolled up', () => {
    expect(anchorOf({ away: true })).toEqual({ minIndexForVisible: 0 });
  });
});
