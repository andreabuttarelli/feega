import { describe, expect, it } from 'vitest';
import { keepSame } from './keep-same';

describe('keepSame', () => {
  it('gives back the value it had when the content is the same, so nobody downstream wakes', () => {
    const kept = keepSame<{ at: string }[]>();
    const first = kept([{ at: 'a' }]);

    expect(kept([{ at: 'a' }])).toBe(first);
    expect(kept([{ at: 'b' }])).not.toBe(first);
  });
});
