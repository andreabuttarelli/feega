import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, Field, FILTER_FIELDS, filterQuery, isDefault, parseFilters, rpcArgs, summary } from './retention-filters';

const parse = (query: string) => parseFilters(new URLSearchParams(query));

describe('parseFilters', () => {
  it('gives the default when the url has no filter', () => {
    expect(parse('range=30d')).toEqual(DEFAULT_FILTERS);
  });

  it('reads every filter from the url', () => {
    expect(parse('unit=devices&population=signed_in&entry=edit&return=opened&ci=include')).toEqual({
      unit: 'devices',
      population: 'signed_in',
      entry: 'edit',
      return: 'opened',
      ci: 'include'
    });
  });

  it('ignores a value outside the table', () => {
    expect(parse('unit=users&entry=drop table')).toEqual(DEFAULT_FILTERS);
  });
});

describe('rpcArgs', () => {
  it('maps the default to the arguments that reproduce today numbers', () => {
    expect(rpcArgs(DEFAULT_FILTERS)).toEqual({ p_unit: 'installs', p_population: 'all', p_entry: 'any', p_return: 'any', p_exclude_ci: true });
  });

  it('maps a chosen filter set', () => {
    expect(rpcArgs({ unit: 'devices', population: 'anonymous', entry: 'project', return: 'edit', ci: 'include' })).toEqual({
      p_unit: 'devices',
      p_population: 'anonymous',
      p_entry: 'project',
      p_return: 'edit',
      p_exclude_ci: false
    });
  });
});

describe('isDefault', () => {
  it('is true only for the default set', () => {
    expect(isDefault(DEFAULT_FILTERS)).toBe(true);
    expect(isDefault({ ...DEFAULT_FILTERS, entry: 'edit' })).toBe(false);
  });
});

describe('filterQuery', () => {
  it('writes only what differs from the default', () => {
    expect(filterQuery(DEFAULT_FILTERS)).toBe('');
    expect(filterQuery({ ...DEFAULT_FILTERS, entry: 'edit', unit: 'devices' })).toBe('unit=devices&entry=edit');
  });
});

describe('the table', () => {
  it('has a one line help for every field and option', () => {
    for (const field of FILTER_FIELDS) {
      expect(field.help.length).toBeGreaterThan(0);
      expect(field.options.every((option) => option.help.length > 0)).toBe(true);
    }
  });

  it('declares the fields in the order of the page', () => {
    expect(FILTER_FIELDS.map((field) => field.field)).toEqual([Field.Unit, Field.Population, Field.Entry, Field.Return, Field.Ci]);
  });
});

describe('summary', () => {
  it('names the choice of every filter', () => {
    expect(summary(DEFAULT_FILTERS)).toBe('Installs, all installs, cohort from first seen, return on any event, CI excluded');
  });
});
