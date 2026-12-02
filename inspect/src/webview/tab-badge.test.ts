import { describe, expect, it } from 'vitest';
import { badgeOf } from './tab-badge';

describe('the tab count badge', () => {
  it('is hidden at zero', () => {
    expect(badgeOf(0)).toBeNull();
  });

  it('shows the count as a circle for one digit', () => {
    expect(badgeOf(3)).toEqual({ text: '3', pill: false });
  });

  it('turns into a pill from two digits', () => {
    expect(badgeOf(12)).toEqual({ text: '12', pill: true });
  });
});
