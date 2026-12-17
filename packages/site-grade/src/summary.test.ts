import { describe, expect, it } from 'vitest';
import { Screen, reportOf, tableOf } from './summary';
import type { Category, Grade } from './types';

const category = (id: Category['id'], score: number): Category => ({
  id,
  label: id,
  weight: 8,
  score,
  reason: `${id} reason`,
  findings: [1, 2, 3, 4, 5].map((n) => ({ title: `${id} finding ${n}`, selector: 'h1', value: '12px', why: 'because', fix: 'fix it', penalty: 5 }))
});

const gradeOf = (score: number, viewport: number): Grade => ({
  url: 'https://site.test/',
  title: 'Site',
  viewport,
  score,
  letter: 'B',
  categories: [category('typography', 70), category('slop', 40)],
  elements: 900
});

describe('the score report', () => {
  const report = reportOf('https://site.test/', gradeOf(80, 1440), gradeOf(60, 390));

  it('weights desktop over mobile for the overall score', () => {
    expect(report.score).toBe(74);
    expect(report.letter).toBe('C');
  });

  it('keeps both screens with their viewport', () => {
    expect(report.screens[Screen.Desktop].viewport).toBe(1440);
    expect(report.screens[Screen.Mobile].viewport).toBe(390);
  });

  it('keeps only the three worst findings of a category', () => {
    expect(report.screens[Screen.Desktop].categories[0].findings).toHaveLength(3);
  });

  it('drops the raw metrics so the JSON stays small', () => {
    expect(JSON.stringify(report)).not.toContain('metrics');
  });
});

describe('the score table', () => {
  const table = tableOf(reportOf('https://site.test/', gradeOf(80, 1440), gradeOf(60, 390)));

  it('shows the overall line, one row per category and both screens', () => {
    expect(table).toContain('https://site.test/');
    expect(table).toContain('74/100');
    expect(table).toMatch(/typography\s+70\s+70/);
    expect(table).toMatch(/slop\s+40\s+40/);
    expect(table).toContain('desktop 80');
    expect(table).toContain('mobile 60');
  });
});
