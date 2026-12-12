import { describe, expect, it } from 'vitest';
import { DEFAULT_TAB, LeftTab, Tab, TAB_LABEL } from './tabs';

describe('right bar tabs', () => {
  it('opens on Style by default', () => {
    expect(DEFAULT_TAB).toBe(Tab.Properties);
    expect(TAB_LABEL[DEFAULT_TAB]).toBe('Style');
  });

  it('keeps only Style in the right bar', () => {
    expect(Object.values(Tab)).toEqual([Tab.Properties]);
  });

  it('keeps only Layers, Pages and Components as segments, comments open from the bottom bar', () => {
    expect(Object.values(LeftTab)).toEqual([LeftTab.Layers, LeftTab.Pages, LeftTab.Components, LeftTab.Comments]);
  });
});
