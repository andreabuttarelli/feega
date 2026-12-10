import { describe, expect, it } from 'vitest';
import { compare, CompareStatus, deltaText, statTiles } from './retention-benchmarks';

describe('compare', () => {
  it('is above when we beat the benchmark', () => {
    expect(compare(20, 14)).toEqual({ delta: 6, status: CompareStatus.Above });
  });

  it('is above when we match it', () => {
    expect(compare(14, 14)).toEqual({ delta: 0, status: CompareStatus.Above });
  });

  it('is below when we fall short', () => {
    expect(compare(11, 14)).toEqual({ delta: -3, status: CompareStatus.Below });
  });

  it('rounds the gap to one decimal', () => {
    expect(compare(5.65, 4)).toEqual({ delta: 1.7, status: CompareStatus.Above });
  });

  it('has no verdict without our number or without a benchmark', () => {
    expect(compare(null, 14)).toEqual({ delta: null, status: CompareStatus.None });
    expect(compare(10, null)).toEqual({ delta: null, status: CompareStatus.None });
  });
});

describe('deltaText', () => {
  it('signs the gap with a real minus', () => {
    expect(deltaText(6)).toBe('+6 pts');
    expect(deltaText(-3.5)).toBe('\u22123.5 pts');
    expect(deltaText(0)).toBe('0 pts');
  });
});

describe('statTiles', () => {
  const daily = [
    { day: 1, eligible: 10, retained: 5, rate: 50 },
    { day: 7, eligible: 10, retained: 2, rate: 20 },
    { day: 30, eligible: 0, retained: 0, rate: 0 }
  ];
  const cohorts = [{ week: '2026-11-02', installs: 10, cells: [{ week: 1, rate: 40 }, { week: 4, rate: null }] }];
  const tiles = statTiles(daily, cohorts);
  const tile = (id: string) => tiles.find((entry) => entry.id === id)!;

  it('has one tile per checkpoint', () => {
    expect(tiles.map((entry) => entry.id)).toEqual(['d1', 'd7', 'd30', 'w1', 'w4']);
  });

  it('takes our value from the daily curve and from the weekly cohorts', () => {
    expect(tile('d1').ours).toBe(50);
    expect(tile('w1').ours).toBe(40);
  });

  it('has no value of ours where no cohort is old enough', () => {
    expect(tile('d30').ours).toBeNull();
    expect(tile('w4').ours).toBeNull();
  });

  it('compares with every segment', () => {
    expect(tile('d7').comparisons.map((entry) => entry.segment)).toEqual(['dev tools', 'design tools']);
  });

  it('grades d7 against the sourced dev tools median', () => {
    const dev = tile('d7').comparisons[0];

    expect(dev.benchmark).toBe(30);
    expect(dev.status).toBe(CompareStatus.Below);
    expect(dev.delta).toBe(-10);
    expect(dev.href).toMatch(/^https:\/\//);
  });

  it('shows no public benchmark rather than a made up figure', () => {
    for (const entry of tile('d1').comparisons) {
      expect(entry.benchmark).toBeNull();
      expect(entry.status).toBe(CompareStatus.None);
    }
  });

  it('labels a benchmark whose definition differs from ours', () => {
    expect(tile('d30').comparisons[0].definition).toMatch(/day 28/);
  });
});
