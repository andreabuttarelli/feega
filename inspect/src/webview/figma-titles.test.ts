import { describe, expect, it } from 'vitest';
import { FigmaStep, type FigmaView } from '../host/figma-view';
import { ImportSource } from './import-sources';
import { titleOf } from './figma-titles';

const diff = { step: FigmaStep.Diff } as FigmaView;

describe('the review title', () => {
  it('counts screens and components', () => {
    expect(titleOf(ImportSource.Figma, diff, false, { screens: 4, components: 12 })).toBe('we found 4 screens and 12 components');
  });

  it('names only what there is, and one in the singular', () => {
    expect(titleOf(ImportSource.Figma, diff, false, { screens: 0, components: 12 })).toBe('we found 12 components');
    expect(titleOf(ImportSource.Figma, diff, false, { screens: 1, components: 0 })).toBe('we found 1 screen');
  });
});
