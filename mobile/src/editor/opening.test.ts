import { describe, expect, it } from 'vitest';
import { Phase } from './lines';
import { barLayout, openingOf, percentLine, stageOf, titleOf } from './opening';

describe('openingOf', () => {
  it('moves forward from asking to loading', () => {
    expect(openingOf(Phase.Opening).progress).toBeLessThan(openingOf(Phase.Loading).progress);
  });

  it('has no percentage without history', () => {
    expect(openingOf(Phase.Loading).percent).toBeNull();
  });

  it('says the step in words', () => {
    expect(openingOf(Phase.Opening).words).toBe('Starting your project');
  });
});

describe('titleOf and percentLine', () => {
  it('names the project', () => {
    expect(titleOf('leads')).toBe('opening leads');
    expect(titleOf('')).toBe('opening');
  });

  it('shows a percentage only when known', () => {
    expect(percentLine(null)).toBe('');
    expect(percentLine(42)).toBe('42%');
  });
});

describe('stageOf', () => {
  it('spans the whole screen width', () => {
    expect(stageOf(440).width).toBe(440);
  });

  it('keeps the face in the middle', () => {
    expect(stageOf(375).cx).toBe(187.5);
  });

  it('sits the face where the approved design has it', () => {
    expect(stageOf(390)).toEqual({ width: 390, height: 520, cx: 195, cy: 254 });
  });
});

describe('barLayout', () => {
  it('fits 34 square cells and their gaps inside the side margins', () => {
    const { cell, gap, left } = barLayout(390);

    expect(left).toBe(24);
    expect(gap).toBe(2);
    expect(34 * cell + 33 * gap).toBeCloseTo(390 - 2 * left, 6);
  });

  it('is three cells tall, with the gaps between rows', () => {
    const { cell, gap, height } = barLayout(402);

    expect(height).toBeCloseTo(3 * cell + 2 * gap, 6);
  });
});
