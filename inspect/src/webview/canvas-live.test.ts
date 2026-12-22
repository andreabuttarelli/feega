import { describe, expect, it } from 'vitest';
import { CANVAS_COLUMNS, layoutCanvas } from './canvas-layout';
import { LIVE_CAP, VISIBLE_MARGIN, liveSet, prefetchMargin, visibleKeys, mayBeLive } from './canvas-live';

const pages = Array.from({ length: 10 }, (_, i) => ({ route: `/p${i}`, dynamic: i === 9 }));
const { frames } = layoutCanvas(pages, CANVAS_COLUMNS);
const viewport = { w: 1000, h: 800 };
const home = { scale: 1, x: 0, y: 0 };

it('caps live frames at six', () => {
  expect(LIVE_CAP).toBe(6);
});

describe('liveSet pinned order', () => {
  it('lists the pinned frames in the order given, not the layout order', () => {
    const [desktop, tablet, phone] = frames.slice(0, 3).map((f) => f.key);

    expect(liveSet(frames, home, viewport, [], 0, LIVE_CAP, [phone, desktop, tablet])).toEqual([phone, desktop, tablet]);
  });
});

describe('visibleKeys', () => {
  it('lists the frames that touch the viewport', () => {
    const keys = visibleKeys(frames, home, viewport, 0);

    expect(keys).toContain('/p0::desktop');
    expect(keys).not.toContain('/p0::tablet');
    expect(keys).not.toContain('/p1::desktop');
  });

  it('adds a margin around the viewport, in screen pixels', () => {
    const tablet = frames[1];
    const view = { scale: 1, x: viewport.w + VISIBLE_MARGIN - 1 - tablet.x, y: 0 };

    expect(visibleKeys(frames, view, viewport, VISIBLE_MARGIN)).toContain('/p0::tablet');
    expect(visibleKeys(frames, view, viewport, 0)).not.toContain('/p0::tablet');
  });

  it('follows pan and zoom', () => {
    const far = { scale: 0.1, x: 0, y: -frames[3].y * 0.1 };

    expect(visibleKeys(frames, far, viewport, 0)).toContain('/p1::desktop');
  });
});

describe('liveSet and dynamic routes', () => {
  const blog = (examples: { path: string; label: string }[]) => layoutCanvas([{ route: '/blog/[slug]', dynamic: true, examples }], CANVAS_COLUMNS).frames;
  const wide = { scale: 0.7, x: 0, y: 0 };
  const big = { w: 4000, h: 4000 };

  it('keeps a dynamic route that shows an example', () => {
    expect(liveSet(blog([{ path: '/blog/a', label: 'a' }]), wide, big, [])).toHaveLength(3);
  });

  it('skips a dynamic route without an example', () => {
    expect(liveSet(blog([]), wide, big, [])).toEqual([]);
  });
});

describe('liveSet minimum width', () => {
  const frames = [{ key: 'a', target: 'a', x: 0, y: 0, width: 480, height: 320 }];
  const small = { scale: 0.3, x: 0, y: 0 };
  const viewport = { w: 1000, h: 800 };

  it('keeps a frame that is too small on screen asleep by default', () => {
    expect(liveSet(frames, small, viewport, [])).toEqual([]);
  });

  it('wakes it when the canvas has no minimum width', () => {
    expect(liveSet(frames, small, viewport, [], 0)).toEqual(['a']);
  });
});

describe('liveSet cap', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, target: `k${i}`, x: i * 20, y: 0, width: 400, height: 300 }));
  const viewport = { w: 1000, h: 800 };
  const home = { scale: 1, x: 0, y: 0 };

  it('wakes at most the default cap', () => {
    expect(liveSet(many, home, viewport, [], 0)).toHaveLength(LIVE_CAP);
  });

  it('wakes as many as the canvas allows', () => {
    expect(liveSet(many, home, viewport, [], 0, 12)).toHaveLength(12);
  });
});

describe('prefetch margin', () => {
  it('is the fixed margin, whatever the viewport', () => {
    expect(prefetchMargin({ w: 1440, h: 900 })).toBe(VISIBLE_MARGIN);
    expect(prefetchMargin({ w: 100, h: 80 })).toBe(VISIBLE_MARGIN);
  });

  it('keeps a card a viewport away asleep and wakes one inside the margin', () => {
    const viewport = { w: 1000, h: 800 };
    const view = { scale: 1, x: 0, y: 0 };
    const far = [{ key: 'a', target: '/a', x: 1500, y: 0, width: 400, height: 300 }];
    const near = [{ key: 'b', target: '/b', x: 1100, y: 0, width: 400, height: 300 }];

    expect(liveSet(far, view, viewport, [])).toEqual([]);
    expect(liveSet(near, view, viewport, [])).toEqual(['b']);
  });
});

describe('who may be live', () => {
  const frames = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];

  it('allows everyone when nothing is restricted', () => {
    expect(mayBeLive(frames, null, () => true).map((f) => f.key)).toEqual(['a', 'b', 'c']);
  });

  it('keeps a restricted frame without a picture live until it has one', () => {
    expect(mayBeLive(frames, ['a'], (key) => key === 'b').map((f) => f.key)).toEqual(['a', 'c']);
  });
});

describe('a page that never gives its picture', () => {
  const VIEW = { scale: 1, x: 0, y: 0 };
  const SCREEN = { w: 1000, h: 1000 };
  const at = (key: string, x: number) => ({ key, target: `/${key}`, x, y: 400, width: 300, height: 200 });
  const pages = [at('silent', 350), at('left', 0), at('right', 700)];

  it('gives its place to the others while they need it', () => {
    expect(liveSet(pages, VIEW, SCREEN, ['silent'], 100, 2, [], () => true, (key) => key === 'silent').sort()).toEqual(['left', 'right']);
  });

  it('is live again when there is room', () => {
    expect(liveSet(pages, VIEW, SCREEN, [], 100, 3, [], () => true, (key) => key === 'silent')).toContain('silent');
  });
});
