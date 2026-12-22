import { describe, expect, it } from 'vitest';
import { DiffLineKind } from '../messages';
import { diffStat, fileDiffOf, MAX_DIFF_LINES, reviewOf, summaryOf } from './change-diff';

const lines = (n: number, prefix = 'line') => Array.from({ length: n }, (_, i) => `${prefix} ${i + 1}`).join('\n');

describe('fileDiffOf', () => {
  it('shows the old and new line with numbers and context around it', () => {
    const before = ['a', 'b', 'c', 'padding: 12px;', 'd', 'e', 'f'].join('\n');
    const after = ['a', 'b', 'c', 'padding: 16px;', 'd', 'e', 'f'].join('\n');

    const diff = fileDiffOf({ path: 'src/Button.svelte', before, after })!;

    expect(diff).toMatchObject({ path: 'src/Button.svelte', added: 1, removed: 1 });
    expect(diff.hunks).toHaveLength(1);
    expect(diff.hunks[0].lines).toEqual([
      { kind: DiffLineKind.Context, old: 1, now: 1, text: 'a' },
      { kind: DiffLineKind.Context, old: 2, now: 2, text: 'b' },
      { kind: DiffLineKind.Context, old: 3, now: 3, text: 'c' },
      { kind: DiffLineKind.Removed, old: 4, now: null, text: 'padding: 12px;' },
      { kind: DiffLineKind.Added, old: null, now: 4, text: 'padding: 16px;' },
      { kind: DiffLineKind.Context, old: 5, now: 5, text: 'd' },
      { kind: DiffLineKind.Context, old: 6, now: 6, text: 'e' },
      { kind: DiffLineKind.Context, old: 7, now: 7, text: 'f' }
    ]);
  });

  it('keeps two distant edits as two hunks', () => {
    const before = lines(40);
    const after = before.replace('line 3', 'changed 3').replace('line 38', 'changed 38');

    const diff = fileDiffOf({ path: 'a.css', before, after })!;

    expect(diff.hunks).toHaveLength(2);
    expect(diff).toMatchObject({ added: 2, removed: 2 });
  });

  it('counts an inserted line as one addition', () => {
    const diff = fileDiffOf({ path: 'a.css', before: 'a\nb', after: 'a\nx\nb' })!;

    expect(diff).toMatchObject({ added: 1, removed: 0 });
  });

  it('is null when nothing moved or the file is binary', () => {
    expect(fileDiffOf({ path: 'a.css', before: 'a', after: 'a' })).toBeNull();
    expect(fileDiffOf({ path: 'a.png', before: 'AAAA', after: 'BBBB', encoding: 'base64' })).toBeNull();
  });

  it('cuts a huge diff and says so', () => {
    const diff = fileDiffOf({ path: 'a.css', before: lines(MAX_DIFF_LINES * 2), after: lines(MAX_DIFF_LINES * 2, 'new') })!;

    expect(diff.truncated).toBe(true);
    expect(diff.hunks.flatMap((h) => h.lines).length).toBeLessThanOrEqual(MAX_DIFF_LINES);
    expect(diff.added).toBe(MAX_DIFF_LINES * 2);
  });
});

describe('diffStat', () => {
  it('reads like "Button.svelte +1 −1"', () => {
    const diff = fileDiffOf({ path: 'src/lib/Button.svelte', before: 'a\nb', after: 'a\nc' })!;

    expect(diffStat(diff)).toBe('Button.svelte +1 −1');
  });
});

describe('summaryOf', () => {
  const diff = (before: string, after: string) => fileDiffOf({ path: 'a.css', before, after })!.hunks;

  it('names the declaration old and new value', () => {
    expect(summaryOf('padding', '16px', diff('.a {\n  padding: 12px;\n}', '.a {\n  padding: 16px;\n}'))).toBe('padding 12px → 16px');
  });

  it('shows the swapped utility class', () => {
    expect(summaryOf('padding', '16px', diff('<div class="flex p-3 gap-2">', '<div class="flex p-4 gap-2">'))).toBe('p-3 → p-4');
  });

  it('names a shorthand added as its sides', () => {
    expect(summaryOf('padding', '32px', diff('<h3>x</h3>', '<h3>x</h3>\n.a {\n  padding-top: 32px;\n  padding-left: 32px;\n}'))).toBe('padding added: 32px');
  });

  it('falls back to the property and the new value', () => {
    expect(summaryOf('text', 'Hello', diff('<h1>Hi</h1>', '<h1>Hello</h1>'))).toBe('text → Hello');
  });

  it('says it was added when there was no old value', () => {
    expect(summaryOf('margin', '8px', diff('.a {\n}', '.a {\n  margin: 8px;\n}'))).toBe('margin added: 8px');
  });
});

describe('reviewOf', () => {
  it('pairs the summary with the diffs of the files the edit touched', () => {
    const files = [{ path: 'a.css', before: '.a {\n  gap: 4px;\n}', after: '.a {\n  gap: 8px;\n}' }];

    const review = reviewOf({ prop: 'gap', value: '8px' }, files);

    expect(review.summary).toBe('gap 4px → 8px');
    expect(review.diffs).toHaveLength(1);
  });
});

describe('fileDiffOf on a huge file', () => {
  const HUGE_LINES = 11_000;
  const BUDGET_MS = 100;
  const scattered = (every: number) => lines(HUGE_LINES).split('\n').map((text, i) => (i % every === 0 ? `${text} edited` : text)).join('\n');

  const timed = (before: string, after: string) => {
    const started = performance.now();
    const diff = fileDiffOf({ path: 'big.txt', before, after })!;

    return { diff, ms: performance.now() - started };
  };

  it('diffs an 11,000-line file edited on every third line within the budget', () => {
    const { diff, ms } = timed(lines(HUGE_LINES), scattered(3));

    expect(diff.added).toBe(Math.ceil(HUGE_LINES / 3));
    expect(diff.hunks.flatMap((h) => h.lines)).toHaveLength(MAX_DIFF_LINES);
    expect(ms).toBeLessThan(BUDGET_MS);
  });

  it('diffs an 11,000-line file with one edit in the middle within the budget', () => {
    const middle = HUGE_LINES / 2;
    const after = lines(HUGE_LINES).split('\n').map((text, i) => (i === middle ? 'changed' : text)).join('\n');
    const { diff, ms } = timed(lines(HUGE_LINES), after);

    expect(diff).toMatchObject({ added: 1, removed: 1 });
    expect(ms).toBeLessThan(BUDGET_MS);
  });
});
