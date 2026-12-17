import { describe, expect, it } from 'vitest';
import { clutter, craft, gate } from './craft';
import type { Metrics } from './metrics';
import { FIXTURE_METRICS } from './metrics.fixture';

const ELEMENTS: Record<string, number> = { lingscars: 22 };
const DEFAULT_ELEMENTS = 500;
const DELIBERATE = new Set(['yale']);

const metricsOf = (name: string): Metrics => ({
  ...FIXTURE_METRICS[name],
  distinctFontShare: FIXTURE_METRICS[name].customFontShare,
  treatedHeadingShare: 0,
  displaySamples: [],
  deliberate: DELIBERATE.has(name),
  deliberateSignals: []
});

const factorOf = (name: string): number => {
  const m = metricsOf(name);
  const craftScore = Math.round(100 - craft(m).penalty);
  const clutterScore = Math.round(100 - clutter(m, ELEMENTS[name] ?? DEFAULT_ELEMENTS).penalty);

  return gate(craftScore, clutterScore).factor;
};

describe('the design floor on calibration pages', () => {
  it.each(['arngren', 'lingscars', 'spacejam'])('%s is scaled down hard', (name) => {
    expect(factorOf(name)).toBeLessThan(0.5);
  });

  it.each(['apple', 'linear', 'stripe', 'vercel', 'feega'])('%s clears the floor', (name) => {
    expect(factorOf(name)).toBeGreaterThanOrEqual(0.9);
  });

  it('a deliberate brutalist page does not fail', () => {
    expect(factorOf('yale')).toBeGreaterThanOrEqual(0.9);
  });

  it('a polished page outranks a legacy one', () => {
    expect(factorOf('stripe')).toBeGreaterThan(factorOf('craigslist'));
  });
});
