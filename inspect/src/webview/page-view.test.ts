import { describe, expect, it } from 'vitest';
import { focusedKey, liveKeys, nextPages, pageKeys, prefetchFrames } from './page-view';

describe('page view', () => {
  it('shows the page at desktop, tablet and phone', () => {
    expect(pageKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
  });

  it('focuses the desktop frame until another one is selected', () => {
    expect(focusedKey('/pricing', null)).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::phone')).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/other::phone')).toBe('/pricing::desktop');
  });

  it('keeps every device of the page live, the focused one first', () => {
    expect(liveKeys('/pricing', null)).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
    expect(liveKeys('/pricing', '/pricing::phone')).toEqual(['/pricing::phone', '/pricing::desktop', '/pricing::tablet']);
  });

  it('prefetches the pages next to the open one in the list, the following one first', () => {
    const routes = ['/', '/about', '/pricing', '/download'];

    expect(nextPages(routes, '/about')).toEqual(['/pricing', '/']);
    expect(nextPages(routes, '/')).toEqual(['/about']);
    expect(nextPages(routes, '/download')).toEqual(['/pricing']);
    expect(nextPages(routes, '/gone')).toEqual([]);
  });

  it('prefetches each device of a neighbour at the address it would open', () => {
    const rows = [
      { route: '/', dynamic: false, examples: [] },
      { route: '/blog/[slug]', dynamic: true, examples: [{ path: '/blog/hello' }] },
      { route: '/docs/[...rest]', dynamic: true, examples: [] }
    ];

    const frames = prefetchFrames(rows, '/');

    expect(frames.map((f) => [f.key, f.target])).toEqual([
      ['/blog/[slug]::desktop', '/blog/hello'],
      ['/blog/[slug]::tablet', '/blog/hello'],
      ['/blog/[slug]::phone', '/blog/hello']
    ]);
    expect(frames.map((f) => [f.width, f.height])).toEqual([
      [1440, 900],
      [768, 1024],
      [390, 844]
    ]);
    expect(prefetchFrames(rows, '/blog/[slug]').map((f) => f.key)).toEqual(['/::desktop', '/::tablet', '/::phone']);
  });
});
