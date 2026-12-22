import { describe, expect, it } from 'vitest';
import { arrivedItem } from './board-arrival';

describe('arrivedItem', () => {
  it('is the newest item that was not on the board before', () => {
    expect(arrivedItem(['a', 'b'], ['a', 'b', 'c'])).toBe('c');
  });

  it('is nothing when the board only changed', () => {
    expect(arrivedItem(['a', 'b'], ['b', 'a'])).toBeNull();
    expect(arrivedItem(['a', 'b'], ['a'])).toBeNull();
  });

  it('is nothing when the board was not there before', () => {
    expect(arrivedItem(null, ['a'])).toBeNull();
  });
});
