import { describe, expect, it } from 'vitest';
import { InternalScope } from './internal-scope';
import { ACTIVATED_DEFINITION, ACTIVATED_FILTERS, ACTIVATED_WEEKS, activatedArgs, Granularity, rawArgs, weeksFor } from './retention-activated';
import { DEFAULT_FILTERS } from './retention-filters';

describe('the activated view', () => {
  it('counts devices that made a first edit and came back with an edit', () => {
    expect(ACTIVATED_FILTERS).toEqual({ unit: 'devices', population: 'all', entry: 'edit', return: 'edit', ci: 'exclude' });
  });

  it('measures weeks 1 to 4, then 8 and 12', () => {
    expect(ACTIVATED_WEEKS).toEqual([1, 2, 3, 4, 8, 12]);
  });

  it('states its definition', () => {
    expect(ACTIVATED_DEFINITION).toBe('Devices whose first edit starts the cohort, active again with an edit in week N. CI, internal devices and bots excluded.');
  });

  it('maps to the weekly arguments, internal excluded by default', () => {
    expect(activatedArgs(InternalScope.Exclude)).toEqual({
      p_unit: 'devices',
      p_population: 'all',
      p_entry: 'edit',
      p_return: 'edit',
      p_exclude_ci: true,
      p_exclude_internal: true,
      p_granularity: 'week'
    });
  });

  it('lets internal devices back in when asked', () => {
    expect(activatedArgs(InternalScope.Include).p_exclude_internal).toBe(false);
  });
});

describe('rawArgs', () => {
  it('maps the chosen filters to the daily arguments', () => {
    expect(rawArgs(DEFAULT_FILTERS, InternalScope.Exclude)).toEqual({
      p_unit: 'installs',
      p_population: 'all',
      p_entry: 'any',
      p_return: 'any',
      p_exclude_ci: true,
      p_exclude_internal: true,
      p_granularity: 'day'
    });
  });
});

describe('weeksFor', () => {
  it('keeps the weeks the range has outlived', () => {
    expect(weeksFor(Granularity.Week, 100)).toEqual([1, 2, 3, 4, 8, 12]);
    expect(weeksFor(Granularity.Week, 60)).toEqual([1, 2, 3, 4, 8]);
    expect(weeksFor(Granularity.Week, 20)).toEqual([1, 2, 3, 4]);
    expect(weeksFor(Granularity.Day, 100)).toEqual([1, 2, 3, 4]);
  });
});
