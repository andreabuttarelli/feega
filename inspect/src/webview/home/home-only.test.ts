import { describe, expect, it } from 'vitest';
import { drawsProject } from './home-only';
import { Place } from './place';

describe('the home', () => {
  it('never draws a project, even when one is already running behind it', () => {
    expect(drawsProject(Place.Home)).toBe(false);
  });

  it('gives way to the project once it opens', () => {
    expect(drawsProject(Place.Coming)).toBe(true);
    expect(drawsProject(Place.Project)).toBe(true);
  });
});
