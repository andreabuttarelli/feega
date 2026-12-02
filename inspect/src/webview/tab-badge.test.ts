import { describe, expect, it } from 'vitest';
import { tabCount } from './tab-badge';

describe('the tab count badge', () => {
  it('is hidden at zero', () => {
    expect(tabCount(0)).toBeNull();
  });

  it('shows the count as a circle for one digit', () => {
    expect(tabCount(3)).toEqual({ text: '3', pill: false });
  });

  it('turns into a pill from two digits', () => {
    expect(tabCount(12)).toEqual({ text: '12', pill: true });
  });
});
