import { describe, expect, it } from 'vitest';
import { fromBoardItem } from './item-edit';

describe('an edit made inside a board item', () => {
  it('is told apart by the mount page it comes from, whose bar already says what it changes', () => {
    expect(fromBoardItem({ route: '/__feega/mount?file=src%2FButton.tsx&name=Button' })).toBe(true);
  });

  it('is not an edit made on a page of the app', () => {
    expect(fromBoardItem({ route: '/pricing' })).toBe(false);
    expect(fromBoardItem({})).toBe(false);
  });
});
