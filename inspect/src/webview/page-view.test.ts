import { describe, expect, it } from 'vitest';
import { focusedKey, liveKeys, pageKeys } from './page-view';

describe('page view', () => {
  it('shows the page at desktop, tablet and phone', () => {
    expect(pageKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
  });

  it('focuses the desktop frame until another one is selected', () => {
    expect(focusedKey('/pricing', null)).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::phone')).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/other::phone')).toBe('/pricing::desktop');
  });

  it('keeps only the focused and the hovered frame live', () => {
    expect(liveKeys('/pricing', null, null)).toEqual(['/pricing::desktop']);
    expect(liveKeys('/pricing', '/pricing::tablet', '/pricing::phone')).toEqual(['/pricing::tablet', '/pricing::phone']);
    expect(liveKeys('/pricing', null, '/pricing::desktop')).toEqual(['/pricing::desktop']);
  });
});
