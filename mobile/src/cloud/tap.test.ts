import { describe, expect, it } from 'vitest';
import { takeTap, tapProject } from './tap';

describe('opening a project from a tap', () => {
  it('lets the tapped project start once', () => {
    tapProject('p1');

    expect(takeTap('p1')).toEqual({ app: undefined });
    expect(takeTap('p1')).toBeNull();
  });

  it('never starts a project nobody tapped, as from a link', () => {
    tapProject('p1');

    expect(takeTap('p2')).toBeNull();
    expect(takeTap('')).toBeNull();
  });

  it('carries the app chosen with the tap, only to that project', () => {
    tapProject('p1', 'web');

    expect(takeTap('p2')).toBeNull();
    tapProject('p1', 'web');
    expect(takeTap('p1')).toEqual({ app: 'web' });
  });
});
