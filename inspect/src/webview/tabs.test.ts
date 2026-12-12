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

  it('moves the project tokens to the left bar', () => {
    expect(Object.values(LeftTab)).toContain(LeftTab.Tokens);
  });
});
