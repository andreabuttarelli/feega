import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BarsLine from './BarsLine.svelte';
import { LABEL_PX, labelStep, notesFit, plotHeight } from './bars-layout';

const week = (index: number, note?: string, total?: number) => ({ day: `2026-${String(Math.floor(index / 4) + 1).padStart(2, '0')}-${String((index % 4) * 7 + 1).padStart(2, '0')}`, value: 10 + index, total, note });

describe('plot height', () => {
  it('is tall on a narrow screen and compact on a wide one', () => {
    expect(plotHeight(390)).toBeGreaterThanOrEqual(260);
    expect(plotHeight(390)).toBeLessThanOrEqual(300);
    expect(plotHeight(768)).toBeLessThan(plotHeight(390));
    expect(plotHeight(1440)).toBe(plotHeight(768));
  });
});

describe('x labels', () => {
  it('shows every bar when they fit and thins them out when they do not', () => {
    expect(labelStep(LABEL_PX)).toBe(1);
    expect(labelStep(120)).toBe(1);
    expect(labelStep(LABEL_PX / 2)).toBe(2);
    expect(labelStep(10)).toBe(Math.ceil(LABEL_PX / 10));
  });

  it('never lets two labels be closer than a label is wide', () => {
    for (const slot of [8, 14, 20, 27, 35, 43]) {
      expect(labelStep(slot) * slot).toBeGreaterThanOrEqual(LABEL_PX);
    }
  });
});

describe('growth labels', () => {
  it('shows them when the widest one fits in a bar slot', () => {
    expect(notesFit(['+12%', '-5%'], 60)).toBe(true);
  });

  it('hides them all when the widest one would touch its neighbour', () => {
    expect(notesFit(['+12%', '+1289%'], 30)).toBe(false);
    expect(notesFit(['+12%'], 12)).toBe(false);
  });

  it('shows nothing to fit when there are no labels', () => {
    expect(notesFit([], 40)).toBe(false);
  });
});

describe('bars and line chart', () => {
  const chart = (count: number, note: string | undefined = '+10%') => render(BarsLine, { props: { points: Array.from({ length: count }, (_, index) => week(index, note, (index + 1) * 20)), label: 'Visitors per week' } }).body;
  const textsOf = (body: string, cls: string) => [...body.matchAll(new RegExp(`<text[^>]*class="${cls}[^"]*"[^>]*>([^<]*)</text>`, 'g'))].map((match) => match[1]);

  it('keeps the growth labels in a strip above the plot, where the line never goes', () => {
    const body = chart(12);
    const noteY = Number(body.match(/<text[^>]*y="([\d.]+)"[^>]*class="bar-note/)?.[1]);
    const gridTops = [...body.matchAll(/<line[^>]*y1="([\d.]+)"[^>]*class="grid"/g)].map((match) => Number(match[1]));
    const lineYs = (body.match(/<polyline[^>]*points="([^"]+)"/)?.[1] ?? '').split(' ').map((pair) => Number(pair.split(',')[1]));

    expect(textsOf(body, 'bar-note')).toHaveLength(12);
    expect(noteY).toBeLessThan(Math.min(...gridTops));
    expect(Math.min(...lineYs)).toBeGreaterThanOrEqual(Math.min(...gridTops));
  });

  it('hides the growth labels when there are too many bars for them', () => {
    expect(textsOf(chart(40), 'bar-note')).toHaveLength(0);
  });

  it('thins the x labels when the weeks do not fit', () => {
    const weeks = (body: string) => textsOf(body, 'axis').filter((text) => /^\d\d-\d\d$/.test(text));

    expect(weeks(chart(12)).length).toBeGreaterThan(0);
    expect(weeks(chart(40)).length).toBeLessThan(20);
  });

  it('labels the cumulative scale on the right axis and nowhere on the line', () => {
    const body = chart(12);

    expect(body).toContain('text-anchor="start"');
    expect(body.match(/<polyline/g)).toHaveLength(1);
    expect(body).not.toMatch(/<text[^>]*class="line-label/);
  });
});
