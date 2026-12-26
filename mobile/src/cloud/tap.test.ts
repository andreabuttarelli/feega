import { describe, expect, it } from 'vitest';
import { takeTap, tapProject } from './tap';

describe('opening a project from a tap', () => {
  it('lets the tapped project start once', () => {
    tapProject('p1');

    expect(takeTap('p1')).toBe(true);
    expect(takeTap('p1')).toBe(false);
  });

  it('never starts a project nobody tapped, as from a link', () => {
    tapProject('p1');

    expect(takeTap('p2')).toBe(false);
    expect(takeTap('')).toBe(false);
  });
});
