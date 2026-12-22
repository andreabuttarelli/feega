import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '../markdown';
import { sameBlock } from './stream';

describe('sameBlock', () => {
  it('keeps finished blocks equal while the last one grows', () => {
    const before = parseMarkdown('First paragraph.\n\nSecond par');
    const after = parseMarkdown('First paragraph.\n\nSecond paragraph grows.');

    expect(sameBlock(before[0], after[0])).toBe(true);
    expect(sameBlock(before[1], after[1])).toBe(false);
  });
});
