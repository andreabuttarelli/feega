import { describe, expect, it } from 'vitest';
import { ChartStyle } from '../host/data/dashboard-spec';
import { arcsOf, barsOf, compact, frameOf, lineOf, niceMax, seriesColour, shownTicks, sparkOf } from './dashboard-charts';

describe('niceMax', () => {
  it.each([
    [0, 1],
    [7, 10],
    [23, 50],
    [101, 200],
    [4.2, 5]
  ])('rounds %s up to %s', (value, max) => {
    expect(niceMax(value)).toBe(max);
  });
});

describe('compact', () => {
  it('shortens thousands and millions', () => {
    expect([compact(950), compact(1200), compact(15_300), compact(2_500_000)]).toEqual(['950', '1.2k', '15k', '2.5M']);
  });
});

describe('frame and lines', () => {
  const frame = frameOf(3, 10);

  it('puts one x per label inside the plot and the top value at the top', () => {
    expect(frame.xs).toHaveLength(3);
    expect(frame.xs[0]).toBeLessThan(frame.xs[2]);
    expect(frame.yOf(10)).toBeLessThan(frame.yOf(0));
    expect(frame.ticks[0].text).toBe('10');
  });

  it('draws a line through every value', () => {
    expect(lineOf([0, 5, 10], frame).split('L')).toHaveLength(3);
    expect(lineOf([0, 5, 10], frame).startsWith('M')).toBe(true);
  });

  it('makes a sparkline that fits the box', () => {
    const path = sparkOf([1, 3, 2], 100, 20);

    expect(path.startsWith('M0,')).toBe(true);
    expect(path).toContain('100,');
  });

  it('draws a flat sparkline for no variation', () => {
    expect(sparkOf([4, 4, 4], 100, 20)).toBe('M0,10 L50,10 L100,10');
  });
});

describe('bars', () => {
  const frame = frameOf(2, 10);

  it('puts one bar per value for a single series', () => {
    expect(barsOf([{ name: 'a', values: [4, 8] }], ChartStyle.Bar, frame)).toHaveLength(2);
  });

  it('groups side by side, narrower than the step', () => {
    const bars = barsOf([{ name: 'a', values: [4, 8] }, { name: 'b', values: [2, 6] }], ChartStyle.Grouped, frame);

    expect(bars).toHaveLength(4);
    expect(bars[0].x).not.toBe(bars[1].x);
    expect(bars[0].w).toBeLessThan(frame.step / 2);
  });

  it('stacks on top of the series before', () => {
    const [first, second] = barsOf([{ name: 'a', values: [4] }, { name: 'b', values: [6] }], ChartStyle.Stacked, frameOf(1, 10));

    expect(second.y + second.h).toBeCloseTo(first.y, 5);
    expect(first.x).toBe(second.x);
  });
});

describe('donut', () => {
  it('gives each slice an arc and its share', () => {
    const arcs = arcsOf([{ label: 'a', value: 30 }, { label: 'b', value: 10 }], 50, 30);

    expect(arcs.map((a) => a.share)).toEqual([75, 25]);
    expect(arcs[0].d.startsWith('M')).toBe(true);
  });

  it('is empty when there is nothing to share', () => {
    expect(arcsOf([{ label: 'a', value: 0 }], 50, 30)).toEqual([]);
  });
});

describe('ticks and colours', () => {
  it('shows at most eight labels, always the first', () => {
    const shown = shownTicks(30);

    expect(shown.length).toBeLessThanOrEqual(8);
    expect(shown[0]).toBe(0);
  });

  it('shows every label when there are few', () => {
    expect(shownTicks(3)).toEqual([0, 1, 2]);
  });

  it('starts with blue, then orange, and keeps to the brand', () => {
    expect(seriesColour(0)).toContain('--ui-accent');
    expect(seriesColour(1)).toContain('--ui-orange');
    expect(seriesColour(20)).toBe(seriesColour(20 % 6));
  });
});
