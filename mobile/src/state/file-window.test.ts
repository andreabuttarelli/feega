import { describe, expect, it } from 'vitest';
import { windowOf } from './file-window';

const text = Array.from({ length: 300 }, (_, at) => `line ${at + 1}`).join('\n');

describe('the part of a file shown around a line', () => {
  it('starts a few lines above the line and numbers them as in the file', () => {
    const shown = windowOf(text, 100);

    expect(shown.lines[0]).toEqual({ n: 92, text: 'line 92' });
    expect(shown.lines.find((one) => one.n === 100)?.text).toBe('line 100');
    expect(shown.above).toBe(91);
  });

  it('starts at the top for an early line and counts what is left below', () => {
    const shown = windowOf(text, 2);

    expect(shown.lines[0].n).toBe(1);
    expect(shown.above).toBe(0);
    expect(shown.below).toBe(300 - shown.lines.length);
  });

  it('shows a short file whole', () => {
    expect(windowOf('a\nb\n', 1)).toEqual({ lines: [{ n: 1, text: 'a' }, { n: 2, text: 'b' }], above: 0, below: 0 });
  });

  it('falls back to the top for a line past the end', () => {
    expect(windowOf('a\nb', 99).lines[0].n).toBe(1);
  });
});
