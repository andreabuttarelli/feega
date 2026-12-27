import { describe, expect, it, vi } from 'vitest';
import { CANVAS_COLUMNS, layoutCanvas } from './canvas-layout';
import { LIVE_CAP, MIN_LIVE_WIDTH, STICKY_MARGIN, VISIBLE_MARGIN, liveSet, prefetchMargin } from './canvas-live';
import { MAX_LOADING, POOL_CAP, SETTLE_MS, keyOfWindow, needsQuiet, planPool, settler } from './canvas-pool';

const pages = Array.from({ length: 12 }, (_, i) => ({ route: `/p${i}`, dynamic: i === 11 }));
const { frames } = layoutCanvas(pages, CANVAS_COLUMNS);
const viewport = { w: 1000, h: 800 };
const none = new Set<string>();

describe('liveSet', () => {
  it('shows nothing live while frames are too small to read', () => {
    const far = { scale: 0.1, x: 0, y: 0 };

    expect(frames[0].width * far.scale).toBeLessThan(MIN_LIVE_WIDTH);
    expect(liveSet(frames, far, viewport, [])).toEqual([]);
  });

  it('goes live once frames are wide enough on screen', () => {
    const near = { scale: 0.5, x: 0, y: 0 };
    const live = liveSet(frames, near, viewport, []);

    expect(live.length).toBeGreaterThan(0);
    expect(live.length).toBeLessThanOrEqual(LIVE_CAP);
  });

  it('keeps a frame that drifted just past the margin when it was already live', () => {
    const f = frames[0];
    const view = { scale: 0.5, x: -(f.x + f.width) * 0.5 - prefetchMargin(viewport) - STICKY_MARGIN / 2, y: 0 };

    expect(liveSet(frames, view, viewport, [])).not.toContain(f.key);
    expect(liveSet(frames, view, viewport, [f.key])).toContain(f.key);
  });

  it('drops a frame far beyond the sticky margin', () => {
    const f = frames[0];
    const view = { scale: 0.5, x: -(f.x + f.width) * 0.5 - prefetchMargin(viewport) - STICKY_MARGIN * 2, y: 0 };

    expect(liveSet(frames, view, viewport, [f.key])).not.toContain(f.key);
  });

  it('never includes dynamic routes', () => {
    const view = { scale: 0.5, x: 0, y: -frames.find((f) => f.dynamic)!.y * 0.5 };

    expect(liveSet(frames, view, viewport, []).some((k) => k.startsWith('/p11'))).toBe(false);
  });
});

describe('planPool', () => {
  const plan = (pool: string[], wanted: string[], settled = none) => planPool({ pool, wanted, settled, cap: POOL_CAP, maxLoading: MAX_LOADING });

  const names = ['a', 'b', 'c', 'd', 'e', 'f'];

  it('starts one load at a time, in the given order', () => {
    expect(MAX_LOADING).toBe(1);
    expect(plan([], names).pool).toEqual(['a']);
  });

  it('starts the next one as soon as the one loading finishes', () => {
    expect(plan(['a'], names).pool).toEqual(['a']);
    expect(plan(['a'], names, new Set(['a'])).pool).toEqual(['a', 'b']);
    expect(plan(['a', 'b'], names, new Set(['a', 'b'])).pool).toEqual(['a', 'b', 'c']);
  });

  it('holds twelve live frames without evicting any', () => {
    const twelve = Array.from({ length: 12 }, (_, i) => `k${i}`);

    expect(plan(twelve, twelve, new Set(twelve))).toEqual({ pool: twelve, evicted: [] });
  });

  it('keeps loaded frames mounted when they leave the wanted set', () => {
    const result = plan(['a', 'b'], ['c'], new Set(['a', 'b']));

    expect(result.pool).toEqual(['a', 'b', 'c']);
    expect(result.evicted).toEqual([]);
  });

  it('evicts the least recently wanted frame past the cap, never a wanted one', () => {
    const pool = Array.from({ length: POOL_CAP }, (_, i) => `k${i}`);
    const result = plan(pool, ['k0', 'new'], new Set(pool));

    expect(result.evicted).toEqual(['k1']);
    expect(result.pool).toHaveLength(POOL_CAP);
    expect(result.pool).toContain('k0');
    expect(result.pool).toContain('new');
  });

  it('does not let a frame still loading for the page left behind hold back the one now wanted', () => {
    const result = planPool({ pool: ['old'], wanted: ['new'], settled: none, cap: POOL_CAP, maxLoading: 1 });

    expect(result.pool).toContain('new');
  });

  it('does not reload a frame that is already in the pool', () => {
    const result = plan(['a'], ['a'], new Set(['a']));

    expect(result.pool).toEqual(['a']);
    expect(result.evicted).toEqual([]);
  });
});

describe('settler', () => {
  it('fires once, after the last call has been quiet for the settle time', () => {
    vi.useFakeTimers();
    const fire = vi.fn();
    const settle = settler(fire, SETTLE_MS);

    settle();
    vi.advanceTimersByTime(SETTLE_MS - 1);
    settle();
    vi.advanceTimersByTime(SETTLE_MS - 1);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fire).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('liveSet pinned frames', () => {
  it('keeps a pinned frame live although it is far off screen', () => {
    const f = { key: 'far', target: '/far', x: 90000, y: 90000, width: 400, height: 800 };

    expect(liveSet([f], { scale: 0.5, x: 0, y: 0 }, { w: 1600, h: 900 }, [], 0, LIVE_CAP, ['far'])).toEqual(['far']);
    expect(liveSet([f], { scale: 0.5, x: 0, y: 0 }, { w: 1600, h: 900 }, [], 0, LIVE_CAP, [])).toEqual([]);
  });
});

describe('the frame that painted', () => {
  const frames = { '/a::desktop': { contentWindow: { id: 1 } }, '/b::desktop': { contentWindow: { id: 2 } } } as never;

  it('is found by its window', () => {
    expect(keyOfWindow(frames, (frames as never as Record<string, { contentWindow: unknown }>)['/b::desktop'].contentWindow)).toBe('/b::desktop');
  });

  it('is nothing for a window that is not a card', () => {
    expect(keyOfWindow(frames, { id: 3 } as never)).toBeNull();
    expect(keyOfWindow(frames, null)).toBeNull();
  });
});

describe('the order frames go live', () => {
  const wanted = ['/a', '/b', '/c'];

  it('lets the first frame start at once', () => {
    const plan = planPool({ pool: [], wanted, settled: none, cap: POOL_CAP, maxLoading: MAX_LOADING });

    expect(plan.pool).toEqual(['/a']);
    expect(needsQuiet([], plan, none)).toBe(false);
  });

  it('makes the second frame wait for a quiet moment once the first has loaded', () => {
    const settled = new Set(['/a']);
    const plan = planPool({ pool: ['/a'], wanted, settled, cap: POOL_CAP, maxLoading: MAX_LOADING });

    expect(plan.pool).toEqual(['/a', '/b']);
    expect(needsQuiet(['/a'], plan, settled)).toBe(true);
  });

  it('does not wait when nothing new starts', () => {
    const settled = new Set(['/a']);
    const plan = planPool({ pool: ['/a'], wanted: ['/a'], settled, cap: POOL_CAP, maxLoading: MAX_LOADING });

    expect(needsQuiet(['/a'], plan, settled)).toBe(false);
  });
});
