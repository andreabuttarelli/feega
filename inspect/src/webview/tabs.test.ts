import { describe, expect, it } from 'vitest';
import { DEFAULT_TAB, Tab, TAB_LABEL, tabOnSelection } from './tabs';

describe('right bar tabs', () => {
  it('opens on Style by default', () => {
    expect(DEFAULT_TAB).toBe(Tab.Properties);
    expect(TAB_LABEL[DEFAULT_TAB]).toBe('Style');
  });

  it.each([Tab.Ai, Tab.Tokens, Tab.Seo, Tab.Checks, Tab.Changes, Tab.Properties])('selecting an element leaves %s for Style', (open) => {
    expect(tabOnSelection(open, true)).toBe(Tab.Properties);
  });

  it('keeps the open tab when nothing is selected', () => {
    expect(tabOnSelection(Tab.Ai, false)).toBe(Tab.Ai);
  });

  it('labels the project tokens tab Tokens', () => {
    expect(TAB_LABEL[Tab.Tokens]).toBe('Tokens');
  });

  it('labels the page checks tab Checks', () => {
    expect(TAB_LABEL[Tab.Checks]).toBe('Checks');
  });
});
