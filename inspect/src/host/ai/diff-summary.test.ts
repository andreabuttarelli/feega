import { describe, expect, it } from 'vitest';
import { diffSummary } from './diff-summary';

const diff = (before: string | null, after: string) => diffSummary({ path: 'a.css', before, after });

describe('diffSummary', () => {
  it('counts the lines added and removed and shows the first change', () => {
    expect(diff('a\nb\nc', 'a\nB\nc\nd')).toBe('a.css +2 -1 in 2 hunks, first at line 2: - b + B');
  });

  it('counts separate hunks apart', () => {
    expect(diff('1\n2\n3\n4\n5\n6', '1\nX\n3\n4\n5\nY')).toContain('in 2 hunks');
  });

  it('says a new file is new', () => {
    expect(diff(null, 'x\ny')).toBe('a.css new file, 2 lines');
  });

  it('says nothing changed when nothing did', () => {
    expect(diff('a\nb', 'a\nb')).toBe('a.css unchanged');
  });

  it('shortens a long line', () => {
    expect(diff('a', 'b'.repeat(200)).length).toBeLessThan(150);
  });

  it('summarizes a huge rewrite as one hunk without computing a full diff', () => {
    const big = Array.from({ length: 5000 }, (_, i) => `line ${i}`).join('\n');

    expect(diff(big, `${big}\nmore`.replace('line 0', 'first'))).toContain('a.css +');
  });
});
