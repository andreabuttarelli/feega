import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RangeFilter from './RangeFilter.svelte';

const RANGE = { preset: '30d', from: '2026-11-06', to: '2026-12-05' };

const body = (keep: string) => render(RangeFilter, { props: { range: RANGE, keep } }).body;

describe('range filter', () => {
  it('keeps the other params on every preset link', () => {
    const html = body('sites=landing,app&metric=pageviews');

    expect(html).toContain('href="?range=7d&amp;sites=landing,app&amp;metric=pageviews"');
    expect(html).toContain('href="?range=90d&amp;sites=landing,app&amp;metric=pageviews"');
  });

  it('keeps the other params when a custom range is applied', () => {
    expect(body('sites=landing,app')).toMatch(/<input type="hidden" name="sites" value="landing,app"/);
  });

  it('links plain presets when there is nothing to keep', () => {
    expect(body('')).toContain('href="?range=7d"');
  });
});
