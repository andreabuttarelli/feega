import { describe, expect, it } from 'vitest';
import { PAGE_GAP, focusedKey, liveKeys, loadKeys, nextPages, pageHeights, pageKeys, prefetchFrames, snugPage } from './page-view';
import { columnsOfPages, layoutFlows } from './flow-layout';
import { placedFrames } from './flow-boxes';
import { Size } from './sizes';

describe('page heights', () => {
  const targetOf = (key: string) => (key.startsWith('/blog/[slug]') ? '/blog/b' : key.split('::')[0]);
  const KEY = '/blog/[slug]::desktop';

  it('ignores the picture of another example', () => {
    const snaps = { [KEY]: { target: '/blog/a', height: 9000 } };

    expect(pageHeights(snaps, {}, targetOf)).toEqual({});
  });

  it('uses the picture of the example on show', () => {
    const snaps = { [KEY]: { target: '/blog/b', height: 3000 } };

    expect(pageHeights(snaps, {}, targetOf)).toEqual({ [KEY]: 3000 });
  });

  it('follows the live height of the example once it loads, taller or shorter', () => {
    const snaps = { [KEY]: { target: '/blog/b', height: 3000 } };

    expect(pageHeights(snaps, { [KEY]: { target: '/blog/b', height: 1200 } }, targetOf)).toEqual({ [KEY]: 1200 });
  });

  it('drops a live height measured on another example', () => {
    expect(pageHeights({}, { [KEY]: { target: '/blog/a', height: 8000 } }, targetOf)).toEqual({});
  });
});

describe('page view', () => {
  it('shows the page at desktop, XL, tablet and phone', () => {
    expect(pageKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::xl', '/pricing::tablet', '/pricing::phone']);
  });

  it('focuses the desktop frame until another one is selected', () => {
    expect(focusedKey('/pricing', null)).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::phone')).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/other::phone')).toBe('/pricing::desktop');
  });

  it('keeps every device of the page live, the focused one first', () => {
    expect(liveKeys('/pricing', null)).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone', '/pricing::xl']);
    expect(liveKeys('/pricing', '/pricing::phone')).toEqual(['/pricing::phone', '/pricing::desktop', '/pricing::tablet', '/pricing::xl']);
  });

  it('loads the XL frame last', () => {
    expect(loadKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone', '/pricing::xl']);
  });

  it('keeps the focused XL frame first among the live ones', () => {
    expect(liveKeys('/pricing', '/pricing::xl')).toEqual(['/pricing::xl', '/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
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
      ['/blog/[slug]::xl', '/blog/hello'],
      ['/blog/[slug]::tablet', '/blog/hello'],
      ['/blog/[slug]::phone', '/blog/hello']
    ]);
    expect(frames.map((f) => [f.width, f.height])).toEqual([
      [1440, 900],
      [1920, 1080],
      [768, 1024],
      [390, 844]
    ]);
    expect(prefetchFrames(rows, '/blog/[slug]').map((f) => f.key)).toEqual(['/::desktop', '/::xl', '/::tablet', '/::phone']);
  });
});

describe('devices row', () => {
  const ORDER = [Size.Desktop, Size.Xl, Size.Tablet, Size.Phone];
  const pages = [{ route: '/a', dynamic: false }];
  const heightsOf = (tablet: number, phone: number) => ({ '/a::desktop': 900, '/a::xl': 900, '/a::tablet': tablet, '/a::phone': phone });

  it.each([
    [6000, 900],
    [3000, 8000],
    [2400, 1200],
    [20000, 20000]
  ])('a focused page with a %i tablet and a %i phone keeps every device in one row', (tablet, phone) => {
    const heights = heightsOf(tablet, phone);
    const roomy = layoutFlows(pages, columnsOfPages(['/a']), { '/a': [Size.Xl, Size.Tablet, Size.Phone] }, heights);
    const auto = { ...roomy, ...snugPage(roomy) };
    const frames = placedFrames(auto.frames, {}, [], [], pageKeys('/a'), heights, PAGE_GAP);
    const bySize = ORDER.map((size) => frames.find((f) => f.size === size)!);

    expect(new Set(bySize.map((f) => f.y)).size).toBe(1);
    expect(bySize.map((f) => f.x)).toEqual([...bySize.map((f) => f.x)].sort((a, b) => a - b));
    bySize.slice(1).forEach((f, i) => expect(f.x - (bySize[i].x + bySize[i].width)).toBe(PAGE_GAP));
  });
});
