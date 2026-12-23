import { describe, expect, it } from 'vitest';
import { PAGE_GAP, focusedKey, liveKeys, liveWith, wokenKey, loadKeys, nextPages, pageDevices, pageHeights, pageKeys, placeholderBoxes, prefetchFrames, snugPage, reportsTarget, withReport } from './page-view';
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
  it('shows only Desktop and Phone by default and enables Tablet or XL per route', () => {
    expect(pageKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::phone']);
    expect(pageKeys('/pricing', { '/pricing': [Size.Tablet] })).toEqual(['/pricing::desktop', '/pricing::tablet', '/pricing::phone']);
    expect(pageKeys('/pricing', { '/pricing': [Size.Xl] })).toEqual(['/pricing::desktop', '/pricing::xl', '/pricing::phone']);
    expect(pageKeys('/pricing', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual(['/pricing::desktop', '/pricing::xl', '/pricing::tablet', '/pricing::phone']);
    expect(pageKeys('/other', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual(['/other::desktop', '/other::phone']);
    expect(pageDevices('/pricing')).toEqual({ '/pricing': [Size.Phone] });
    expect(pageDevices('/pricing', { '/pricing': [Size.Tablet] })).toEqual({ '/pricing': [Size.Tablet, Size.Phone] });
    expect(pageDevices('/pricing', { '/pricing': [Size.Xl] })).toEqual({ '/pricing': [Size.Xl, Size.Phone] });
    expect(pageDevices('/pricing', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual({ '/pricing': [Size.Xl, Size.Tablet, Size.Phone] });
    expect(pageDevices('/other', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual({ '/other': [Size.Phone] });
  });

  it('focuses the desktop frame until an enabled device is selected', () => {
    expect(focusedKey('/pricing', null)).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::phone')).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/other::phone')).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::tablet')).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::tablet', { '/pricing': [Size.Tablet] })).toBe('/pricing::tablet');
    expect(focusedKey('/pricing', '/pricing::xl')).toBe('/pricing::desktop');
    expect(focusedKey('/pricing', '/pricing::xl', { '/pricing': [Size.Xl] })).toBe('/pricing::xl');
  });

  it('focuses the phone frame first when the app opens on a phone', () => {
    expect(focusedKey('/pricing', null, {}, Size.Phone)).toBe('/pricing::phone');
    expect(focusedKey('/pricing', '/pricing::tablet', { '/pricing': [Size.Tablet] }, Size.Phone)).toBe('/pricing::tablet');
    expect(liveKeys('/pricing', null, {}, Size.Phone)).toEqual(['/pricing::phone']);
  });

  it('keeps only the focused device live, the others rest as pictures', () => {
    expect(liveKeys('/pricing', null)).toEqual(['/pricing::desktop']);
    expect(liveKeys('/pricing', '/pricing::phone')).toEqual(['/pricing::phone']);
    expect(liveKeys('/pricing', null, { '/pricing': [Size.Tablet] })).toEqual(['/pricing::desktop']);
  });

  it('loads enabled extra frames after Desktop and Phone', () => {
    expect(loadKeys('/pricing')).toEqual(['/pricing::desktop', '/pricing::phone']);
    expect(loadKeys('/pricing', { '/pricing': [Size.Tablet] })).toEqual(['/pricing::desktop', '/pricing::phone', '/pricing::tablet']);
    expect(loadKeys('/pricing', { '/pricing': [Size.Xl] })).toEqual(['/pricing::desktop', '/pricing::phone', '/pricing::xl']);
    expect(loadKeys('/pricing', { '/pricing': [Size.Xl, Size.Tablet] })).toEqual(['/pricing::desktop', '/pricing::phone', '/pricing::tablet', '/pricing::xl']);
    expect(loadKeys('/other', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual(['/other::desktop', '/other::phone']);
  });

  it('keeps a focused extra frame as the only live one', () => {
    expect(liveKeys('/pricing', '/pricing::xl', { '/pricing': [Size.Tablet, Size.Xl] })).toEqual(['/pricing::xl']);
    expect(liveKeys('/pricing', '/pricing::tablet', { '/pricing': [Size.Tablet] })).toEqual(['/pricing::tablet']);
  });

  it('prefetches the pages next to the open one in the list, the following one first', () => {
    const routes = ['/', '/about', '/pricing', '/download'];

    expect(nextPages(routes, '/about')).toEqual(['/pricing', '/']);
    expect(nextPages(routes, '/')).toEqual(['/about']);
    expect(nextPages(routes, '/download')).toEqual(['/pricing']);
    expect(nextPages(routes, '/gone')).toEqual([]);
  });

  it('prefetches each enabled device of a neighbour at the address it would open', () => {
    const rows = [
      { route: '/', dynamic: false, examples: [] },
      { route: '/blog/[slug]', dynamic: true, examples: [{ path: '/blog/hello' }] },
      { route: '/docs/[...rest]', dynamic: true, examples: [] }
    ];

    const frames = prefetchFrames(rows, '/');

    expect(frames.map((f) => [f.key, f.target])).toEqual([
      ['/blog/[slug]::desktop', '/blog/hello'],
      ['/blog/[slug]::phone', '/blog/hello']
    ]);
    expect(frames.map((f) => [f.width, f.height])).toEqual([
      [1440, 900],
      [390, 844]
    ]);
    expect(prefetchFrames(rows, '/', { '/blog/[slug]': [Size.Tablet, Size.Xl] }).map((f) => f.key)).toEqual(['/blog/[slug]::desktop', '/blog/[slug]::xl', '/blog/[slug]::tablet', '/blog/[slug]::phone']);
    expect(prefetchFrames(rows, '/blog/[slug]').map((f) => f.key)).toEqual(['/::desktop', '/::phone']);
  });

  it('places placeholders for disabled Tablet and XL frames next to the focused page', () => {
    const base = { route: '/pricing', dynamic: false, target: '/pricing', y: 100, height: 900, pageHeight: 900 };
    const frames = [
      { ...base, key: '/pricing::desktop', size: Size.Desktop, x: 0, width: 1440 },
      { ...base, key: '/pricing::phone', size: Size.Phone, x: 1520, width: 390 }
    ];

    expect(placeholderBoxes(frames, null, [])).toEqual([]);
    expect(placeholderBoxes(frames, '/other', [])).toEqual([]);
    expect(placeholderBoxes(frames, '/pricing', [])).toEqual([
      { size: Size.Tablet, label: 'Tablet', x: 1990, y: 100, width: 768, height: 1024 },
      { size: Size.Xl, label: 'Desktop XL', x: 2838, y: 100, width: 1920, height: 1080 }
    ]);
    expect(placeholderBoxes(frames, '/pricing', [Size.Tablet])).toEqual([
      { size: Size.Xl, label: 'Desktop XL', x: 1990, y: 100, width: 1920, height: 1080 }
    ]);
    expect(placeholderBoxes(frames, '/pricing', [Size.Xl])).toEqual([
      { size: Size.Tablet, label: 'Tablet', x: 1990, y: 100, width: 768, height: 1024 }
    ]);
    expect(placeholderBoxes(frames, '/pricing', [Size.Tablet, Size.Xl])).toEqual([]);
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
    const frames = placedFrames(auto.frames, {}, [], [], pageKeys('/a', { '/a': [Size.Tablet, Size.Xl] }), heights, PAGE_GAP);
    const bySize = ORDER.map((size) => frames.find((f) => f.size === size)!);

    expect(new Set(bySize.map((f) => f.y)).size).toBe(1);
    expect(bySize.map((f) => f.x)).toEqual([...bySize.map((f) => f.x)].sort((a, b) => a - b));
    bySize.slice(1).forEach((f, i) => expect(f.x - (bySize[i].x + bySize[i].width)).toBe(PAGE_GAP));
  });

  it('wakes a resting device the pointer dwells on, and never while the canvas moves', () => {
    expect(wokenKey(null, '/p::phone', false, '/p::desktop')).toBe('/p::phone');
    expect(wokenKey(null, '/p::phone', true, '/p::desktop')).toBeNull();
    expect(wokenKey('/p::phone', null, false, '/p::desktop')).toBe('/p::phone');
    expect(wokenKey(null, '/p::desktop', false, '/p::desktop')).toBeNull();
  });

  it('adds the woken device to the live ones once', () => {
    expect(liveWith(['/p::desktop'], '/p::phone')).toEqual(['/p::desktop', '/p::phone']);
    expect(liveWith(['/p::desktop'], '/p::desktop')).toEqual(['/p::desktop']);
    expect(liveWith(['/p::desktop'], null)).toEqual(['/p::desktop']);
  });
});

describe('a height report belongs to the route it measured', () => {
  it('is taken from the page the frame shows', () => {
    expect(reportsTarget('/plugins', '/plugins')).toBe(true);
    expect(reportsTarget('/plugins', '/plugins?tab=a#top')).toBe(true);
  });

  it('is refused from another route, such as a page left behind by a client-side navigation', () => {
    expect(reportsTarget('/', '/plugins')).toBe(false);
  });

  it('is taken when the page did not say which route it measured', () => {
    expect(reportsTarget(undefined, '/plugins')).toBe(true);
    expect(reportsTarget('/plugins', null)).toBe(true);
  });
});

describe('a height report that arrives before its route is known', () => {
  const KEY = '/plugins::desktop';
  const known = (key: string) => key.split('::')[0];

  it('is kept and used once the route resolves', () => {
    const live = withReport({}, KEY, 4000, '/plugins', null);

    expect(pageHeights({}, live, () => null)).toEqual({ [KEY]: 4000 });
    expect(pageHeights({}, live, known)).toEqual({ [KEY]: 4000 });
  });

  it('is ignored once the route resolves to another page', () => {
    const live = withReport({}, KEY, 4000, '/pricing', null);

    expect(pageHeights({}, live, known)).toEqual({});
  });

  it('does not replace a good height with a report from another route', () => {
    const good = withReport({}, KEY, 4000, '/plugins', '/plugins');

    expect(withReport(good, KEY, 900, '/', '/plugins')).toBe(good);
  });
});
