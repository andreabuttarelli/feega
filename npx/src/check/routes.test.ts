import { describe, expect, it } from 'vitest';
import { DISCOVERY_CAP, routesToCheck } from './routes';

describe('routes to check', () => {
  it('uses the routes given, as they are', () => {
    expect(routesToCheck({ given: ['/pricing', '/about'], found: ['/x'] })).toEqual(['/pricing', '/about']);
  });

  it('starts at the home page followed by the links found on it', () => {
    expect(routesToCheck({ given: [], found: ['/pricing', '/about'] })).toEqual(['/', '/pricing', '/about']);
  });

  it('lists each route once and keeps the home page first', () => {
    expect(routesToCheck({ given: [], found: ['/', '/a', '/a'] })).toEqual(['/', '/a']);
  });

  it('caps the discovered routes', () => {
    const found = Array.from({ length: DISCOVERY_CAP + 5 }, (_, i) => `/p${i}`);

    expect(routesToCheck({ given: [], found })).toHaveLength(DISCOVERY_CAP + 1);
  });

  it('adds a missing slash to a route given', () => {
    expect(routesToCheck({ given: ['pricing'], found: [] })).toEqual(['/pricing']);
  });
});
