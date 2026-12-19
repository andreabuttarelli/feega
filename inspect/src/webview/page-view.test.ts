import { describe, expect, it } from 'vitest';
import { PAGE_GAP, focusedKey, liveKeys, loadKeys, nextPages, pageDevices, pageHeights, pageKeys, prefetchFrames, snugPage, xlBox } from './page-view';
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
  it('excludes XL by default and includes it only for enabled routes', () => {
    expect(pageKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
    expect(pageKeys('/pricing', ['/pricing'])).toEqual(['/pricing::desktop', '/pricing::xl', '/pricing::tablet', '/pricing::phone']);
    expect(pageKeys('/other', ['/pricing'])).toEqual(['/other::desktop', '/other::tablet', '/other::phone']);
    expect(pageDevices('/pricing')).toEqual({ '/pricing': [Size.Tablet, Size.Phone] });
    expect(pageDevices('/pricing', ['/pricing'])).toEqual({ '/pricing': [Size.Xl, Size.Tablet, Size.Phone] });
    expect(pageDevices('/other', ['/pricing'])).toEqual({ '/other': [Size.Tablet, Size.Phone] });
  });

  it('focuses the desktop frame until another one is selected', () => {
    expect(focusedKey('/pricing', null)).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::phone')).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/other::phone')).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::xl')).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::xl', ['/pricing'])).toBe('/pricing::xl');
  });

  it('keeps every active device of the page live, the focused one first', () => {
    expect(liveKeys('/pricing', null)).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
    expect(liveKeys('/pricing', '/pricing::phone')).toEqual(['/pricing::phone', '/pricing::desktop', '/pricing::tablet']);
    expect(liveKeys('/pricing', null, ['/pricing'])).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone', '/pricing::xl']);
  });

  it('loads the XL frame last only when enabled for the route', () => {
    expect(loadKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
    expect(loadKeys('/pricing', ['/pricing'])).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone', '/pricing::xl']);
    expect(loadKeys('/other', ['/pricing'])).toEqual(['/other::desktop', '/other::tablet', '/other::phone']);
  });

  it('keeps the focused XL frame first among the live ones when enabled', () => {
    expect(liveKeys('/pricing', '/pricing::xl', ['/pricing'])).toEqual(['/pricing::xl', '/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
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
    expect(prefetchFrames(rows, '/', ['/blog/[slug]']).map((f) => f.key)).toEqual(['/blog/[slug]::desktop', '/blog/[slug]::xl', '/blog/[slug]::tablet', '/blog/[slug]::phone']);
    expect(prefetchFrames(rows, '/blog/[slug]').map((f) => f.key)).toEqual(['/::desktop', '/::tablet', '/::phone']);
  });

  it('places the XL placeholder next to the page frames only while XL is disabled', () => {
    const base = { route: '/pricing', dynamic: false, target: '/pricing', y: 100, height: 900, pageHeight: 900 };
    const frames = [
      { ...base, key: '/pricing::desktop', size: Size.Desktop, x: 0, width: 1440 },
      { ...base, key: '/pricing::tablet', size: Size.Tablet, x: 1520, width: 768 },
      { ...base, key: '/pricing::phone', size: Size.Phone, x: 2368, width: 390 }
    ];

    expect(xlBox(frames, '/pricing')).toEqual({ x: 2368 + 390 + PAGE_GAP, y: 100, width: 1920, height: 1080 });
    expect(xlBox([...frames, { ...base, key: '/pricing::xl', size: Size.Xl, x: 2838, width: 1920 }], '/pricing')).toBeNull();
    expect(xlBox(frames, '/other')).toBeNull();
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
    const frames = placedFrames(auto.frames, {}, [], [], pageKeys('/a', ['/a']), heights, PAGE_GAP);
    const bySize = ORDER.map((size) => frames.find((f) => f.size === size)!);

    expect(new Set(bySize.map((f) => f.y)).size).toBe(1);
    expect(bySize.map((f) => f.x)).toEqual([...bySize.map((f) => f.x)].sort((a, b) => a - b));
    bySize.slice(1).forEach((f, i) => expect(f.x - (bySize[i].x + bySize[i].width)).toBe(PAGE_GAP));
  });
});
