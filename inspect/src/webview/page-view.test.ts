import { describe, expect, it } from 'vitest';
import { reportsTarget } from './page-view';

describe('a height report belongs to the route it measured', () => {
  it('is taken from the page the frame shows', () => {
    expect(reportsTarget('/plugins', '/plugins')).toBe(true);
    expect(reportsTarget('/plugins', '/plugins?tab=a#top')).toBe(true);
  });

  it('is refused from another route, such as a page left behind by a client-side navigation', () => {
    expect(reportsTarget('/', '/plugins')).toBe(false);
  });

  it('is taken when the page did not say which route it measured', () => {
    expect(reportsTarget(undefined, '/plugins')).toBe(true);
    expect(reportsTarget('/plugins', null)).toBe(true);
  });
});
