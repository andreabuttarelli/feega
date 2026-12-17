import { describe, expect, it } from 'vitest';
import { DEFAULT_KEY, Indicator, MAX_DOTS, differentFrom, indicatorOf, slidesOf, stepOf } from './component-carousel';
import type { Variant } from './prop-controls';

const variant = (label: string): Variant => ({ label, props: { kind: label } });

describe('slidesOf', () => {
  it('has no slides for a component without variants', () => {
    expect(slidesOf([])).toEqual([]);
  });

  it('starts with the default props, then one slide per variant', () => {
    const slides = slidesOf([variant('kind=a'), variant('kind=b')]);

    expect(slides.map((slide) => slide.key)).toEqual([DEFAULT_KEY, 'kind=a', 'kind=b']);
    expect(slides[0].variant).toBeNull();
    expect(slides[2].variant).toEqual(variant('kind=b'));
  });
});

describe('stepOf', () => {
  it('moves forward and back', () => {
    expect(stepOf(1, 1, 4)).toBe(2);
    expect(stepOf(1, -1, 4)).toBe(0);
  });

  it('wraps past either end', () => {
    expect(stepOf(3, 1, 4)).toBe(0);
    expect(stepOf(0, -1, 4)).toBe(3);
  });

  it('stays on the first slide when there is nothing to step through', () => {
    expect(stepOf(0, 1, 0)).toBe(0);
  });
});

describe('indicatorOf', () => {
  it('shows one dot per slide while they fit', () => {
    expect(indicatorOf(2, MAX_DOTS)).toEqual({ kind: Indicator.Dots, index: 2, count: MAX_DOTS });
  });

  it('collapses to a position count when there are too many dots', () => {
    expect(indicatorOf(2, MAX_DOTS + 6)).toEqual({ kind: Indicator.Count, text: `3/${MAX_DOTS + 6}` });
  });
});

describe('differentFrom', () => {
  const both = (kind: string, size: string): Variant => ({ label: `kind=${kind} · size=${size}`, props: { kind, size } });

  it('drops the variant that is the default props', () => {
    const variants = [both('primary', 'sm'), both('primary', 'lg'), both('ghost', 'sm')];

    expect(differentFrom(variants, { kind: 'primary', size: 'sm', label: 'Go' }).map((v) => v.label)).toEqual(['kind=primary · size=lg', 'kind=ghost · size=sm']);
  });

  it('keeps every variant when none is the default', () => {
    expect(differentFrom([both('ghost', 'lg')], { kind: 'primary', size: 'sm' })).toHaveLength(1);
  });
});
