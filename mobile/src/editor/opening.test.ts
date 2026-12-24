import { describe, expect, it } from 'vitest';
import { Phase } from './lines';
import { barCells, openingOf, percentLine, stageOf, titleOf } from './opening';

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

describe('barCells', () => {
  it('fills a share of the cells', () => {
    expect(barCells(0.5, 20)).toBe(10);
    expect(barCells(0, 20)).toBe(0);
    expect(barCells(1.4, 20)).toBe(20);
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
});
