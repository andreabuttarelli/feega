import { describe, expect, it } from 'vitest';
import { Act, pathOf, type PathStep } from './branch-path';

const step = (src: string, act: Act = Act.Click, nth = 0): PathStep => ({ src, nth, act });

const branch = (id: string, parent: string | null, at: PathStep | null) => ({ id, parent, step: at });

describe('pathOf', () => {
  it('lists the gestures from the page down to the branch', () => {
    const branches = [branch('b1', null, step('nav:1:1', Act.Hover)), branch('b2', 'b1', step('item:2:2'))];

    expect(pathOf(branches, 'b2')).toEqual([step('nav:1:1', Act.Hover), step('item:2:2')]);
  });

  it('is one gesture for a branch of the page', () => {
    expect(pathOf([branch('b1', null, step('add:1:1'))], 'b1')).toEqual([step('add:1:1')]);
  });

  it('has no path when a gesture on the way was not recorded', () => {
    const branches = [branch('b1', null, null), branch('b2', 'b1', step('item:2:2'))];

    expect(pathOf(branches, 'b2')).toBeNull();
  });

  it('has no path for a branch that is not there', () => {
    expect(pathOf([], 'b9')).toBeNull();
  });
});
