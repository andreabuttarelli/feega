import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTROLS, Range } from '../host/data/dashboard-controls';
import { customReady, withCompare, withDates, withFilter, withRange } from './dashboard-controls-view';

describe('control changes', () => {
  it('picks a range and keeps the rest', () => {
    expect(withRange({ ...DEFAULT_CONTROLS, compare: true }, Range.Week)).toEqual({ range: Range.Week, compare: true, filters: {} });
  });

  it('picks dates and turns the range to custom', () => {
    expect(withDates(DEFAULT_CONTROLS, '2026-12-01', '2026-12-10')).toMatchObject({ range: Range.Custom, from: '2026-12-01', to: '2026-12-10' });
  });

  it('is not ready to run a custom range without both dates', () => {
    expect(customReady({ ...DEFAULT_CONTROLS, range: Range.Custom, from: '2026-12-01' })).toBe(false);
    expect(customReady(withDates(DEFAULT_CONTROLS, '2026-12-01', '2026-12-10'))).toBe(true);
    expect(customReady(DEFAULT_CONTROLS)).toBe(true);
  });

  it('switches compare', () => {
    expect(withCompare(DEFAULT_CONTROLS, true).compare).toBe(true);
  });

  it('sets a filter and clears it on the empty value', () => {
    const on = withFilter(DEFAULT_CONTROLS, 'channel', 'ads');

    expect(on.filters).toEqual({ channel: 'ads' });
    expect(withFilter(on, 'channel', '').filters).toEqual({});
  });
});
