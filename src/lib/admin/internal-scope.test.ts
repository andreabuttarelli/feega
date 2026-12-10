import { describe, expect, it } from 'vitest';
import { excludesInternal, internalQuery, InternalScope, parseInternal } from './internal-scope';

const parse = (query: string) => parseInternal(new URLSearchParams(query));

describe('parseInternal', () => {
  it('excludes internal devices by default', () => {
    expect(parse('range=30d')).toBe(InternalScope.Exclude);
  });

  it('reads include from the url', () => {
    expect(parse('internal=include')).toBe(InternalScope.Include);
  });

  it('ignores a value outside the table', () => {
    expect(parse('internal=everything')).toBe(InternalScope.Exclude);
  });
});

describe('internalQuery', () => {
  it('writes only the non default scope', () => {
    expect(internalQuery(InternalScope.Exclude)).toBe('');
    expect(internalQuery(InternalScope.Include)).toBe('internal=include');
  });
});

describe('excludesInternal', () => {
  it('maps the scope to the sql argument', () => {
    expect(excludesInternal(InternalScope.Exclude)).toBe(true);
    expect(excludesInternal(InternalScope.Include)).toBe(false);
  });
});
