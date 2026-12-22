import { describe, expect, it } from 'vitest';
import { DiffLine, lineDiff } from './diff';

describe('lineDiff', () => {
  it('marks a new file as all added', () => {
    expect(lineDiff(null, 'a\nb')).toEqual([
      { kind: DiffLine.Added, text: 'a' },
      { kind: DiffLine.Added, text: 'b' }
    ]);
  });

  it('keeps the shared head and tail and marks the middle', () => {
    expect(lineDiff('a\nb\nc', 'a\nx\nc')).toEqual([
      { kind: DiffLine.Same, text: 'a' },
      { kind: DiffLine.Removed, text: 'b' },
      { kind: DiffLine.Added, text: 'x' },
      { kind: DiffLine.Same, text: 'c' }
    ]);
  });
});
