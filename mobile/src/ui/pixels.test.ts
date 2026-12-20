import { describe, expect, it } from 'vitest';
import { Tone, pixelField } from './pixels';

describe('pixelField', () => {
  it('is the same field for the same seed', () => {
    expect(pixelField(7, 12, 6)).toEqual(pixelField(7, 12, 6));
  });

  it('is a different field for another seed', () => {
    expect(pixelField(7, 12, 6)).not.toEqual(pixelField(8, 12, 6));
  });

  it('has one cell per column and row', () => {
    expect(pixelField(1, 12, 6)).toHaveLength(72);
  });

  it('only uses the brand tones', () => {
    const tones = new Set(pixelField(3, 20, 10).map((cell) => cell.tone));

    expect([...tones].every((tone) => Object.values(Tone).includes(tone))).toBe(true);
  });

  it('turns orange toward the bottom and blue toward the top', () => {
    const cells = pixelField(5, 24, 12);
    const share = (rows: (row: number) => boolean, tone: Tone) => cells.filter((cell) => rows(cell.row) && cell.tone === tone).length;

    expect(share((row) => row >= 8, Tone.Orange)).toBeGreaterThan(share((row) => row < 4, Tone.Orange));
    expect(share((row) => row < 4, Tone.Blue)).toBeGreaterThan(share((row) => row >= 8, Tone.Blue));
  });
});
