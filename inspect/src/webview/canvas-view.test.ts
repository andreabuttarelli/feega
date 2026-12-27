import { describe, expect, it } from 'vitest';
import { CANVAS_MAX_ZOOM, CANVAS_MIN_ZOOM, CanvasKey, canvasKeyOf, fitView, showsAny, isTyping, glideView, groupBounds, heldStill, panBy, revealView, WORKABLE_ZOOM, percentOf, stepView, viewChanged, wheelOf, pinchView, zoomAround } from './canvas-view';

const press = (over: Partial<Parameters<typeof canvasKeyOf>[0]> = {}) => ({ key: '', code: '', shiftKey: false, metaKey: false, ctrlKey: false, ...over });
const wheel = (over: Partial<Parameters<typeof wheelOf>[0]> = {}) => ({ deltaX: 0, deltaY: 0, ctrlKey: false, metaKey: false, ...over });

describe('zoomAround', () => {
  it('keeps the world point under the cursor fixed', () => {
    const view = { scale: 0.5, x: 20, y: -10 };
    const at = { x: 100, y: 60 };
    const next = zoomAround(view, 2, at);

    expect(next.scale).toBe(1);
    expect((at.x - next.x) / next.scale).toBeCloseTo((at.x - view.x) / view.scale);
    expect((at.y - next.y) / next.scale).toBeCloseTo((at.y - view.y) / view.scale);
  });

  it('stops at the bounds without drifting', () => {
    expect(zoomAround({ scale: CANVAS_MAX_ZOOM, x: 5, y: 5 }, 2, { x: 50, y: 50 })).toEqual({ scale: CANVAS_MAX_ZOOM, x: 5, y: 5 });
    expect(zoomAround({ scale: CANVAS_MIN_ZOOM, x: 5, y: 5 }, 0.5, { x: 50, y: 50 })).toEqual({ scale: CANVAS_MIN_ZOOM, x: 5, y: 5 });
  });
});

describe('stepView', () => {
  it('zooms by a fixed ratio around the viewport centre', () => {
    const viewport = { w: 800, h: 600 };
    const next = stepView({ scale: 1, x: 0, y: 0 }, 1, viewport);

    expect(next.scale).toBeGreaterThan(1);
    expect((400 - next.x) / next.scale).toBeCloseTo(400);
    expect(stepView(next, -1, viewport).scale).toBeCloseTo(1);
  });
});

describe('panBy', () => {
  it('moves the world by the drag', () => {
    expect(panBy({ scale: 2, x: 10, y: 10 }, -4, 6)).toEqual({ scale: 2, x: 6, y: 16 });
  });
});

describe('fitView', () => {
  const viewport = { w: 1000, h: 500 };

  it('shows all the bounds, centred, with padding', () => {
    const view = fitView({ x: 0, y: 0, width: 2000, height: 500 }, viewport);

    expect(view.scale).toBeLessThan(0.5);
    expect(view.x + 1000 * view.scale).toBeCloseTo(500);
    expect(view.y + 250 * view.scale).toBeCloseTo(250);
  });

  it('never zooms in past real size', () => {
    expect(fitView({ x: 0, y: 0, width: 10, height: 10 }, viewport).scale).toBe(1);
  });

  it('never zooms out past the minimum', () => {
    expect(fitView({ x: 0, y: 0, width: 1e7, height: 1e7 }, viewport).scale).toBe(CANVAS_MIN_ZOOM);
  });

  it('rests at the origin when there is nothing to show', () => {
    expect(fitView({ x: 0, y: 0, width: 0, height: 0 }, viewport)).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

it('fits the page alone, nearly edge to edge, in a narrow pane', () => {
  const page = { x: 0, y: 0, width: 1440 * 0.9, height: 900 };
  const wide = 1440 * fitView(page, { w: 425, h: 776 }).scale;

  expect(wide).toBeGreaterThan(380);
  expect(wide).toBeLessThan(400);
});


describe('fitView with bars over the canvas', () => {
  const viewport = { w: 1000, h: 600 };
  const insets = { top: 120, right: 40, bottom: 100, left: 40 };
  const bounds = { x: 0, y: 0, width: 4000, height: 3000 };

  it('keeps every corner of the bounds clear of the bars', () => {
    const view = fitView(bounds, viewport, insets);
    const top = view.y;
    const bottom = view.y + bounds.height * view.scale;

    expect(top).toBeGreaterThanOrEqual(insets.top - 0.001);
    expect(bottom).toBeLessThanOrEqual(viewport.h - insets.bottom + 0.001);
    expect(view.x).toBeGreaterThanOrEqual(insets.left - 0.001);
    expect(view.x + bounds.width * view.scale).toBeLessThanOrEqual(viewport.w - insets.right + 0.001);
  });

  it('fits at any width, even a narrow one', () => {
    const view = fitView(bounds, { w: 200, h: 600 }, insets);

    expect(view.scale).toBeGreaterThan(0);
    expect(Number.isFinite(view.x)).toBe(true);
  });

  it('does not move a view that has not been measured yet', () => {
    expect(fitView(bounds, { w: 0, h: 0 })).toEqual({ scale: 1, x: 0, y: 0 });
  });
});

describe('showsAny', () => {
  const viewport = { w: 1000, h: 600 };
  const boxes = [{ x: 0, y: 0, width: 400, height: 300 }];

  it('is true when an item is on screen', () => {
    expect(showsAny({ scale: 1, x: 100, y: 100 }, viewport, boxes)).toBe(true);
  });

  it('is false when the view looks at empty space', () => {
    expect(showsAny({ scale: 1, x: -9000, y: 0 }, viewport, boxes)).toBe(false);
    expect(showsAny({ scale: 0.02, x: 5000, y: 5000 }, viewport, boxes)).toBe(false);
  });

  it('is true for an empty board, which has nothing to show', () => {
    expect(showsAny({ scale: 1, x: -9000, y: 0 }, viewport, [])).toBe(true);
  });
});

describe('wheelOf', () => {
  it.each([
    ['cmd wheel', wheel({ metaKey: true, deltaY: -10 }), 'zoom'],
    ['ctrl wheel', wheel({ ctrlKey: true, deltaY: 10 }), 'zoom'],
    ['plain wheel', wheel({ deltaX: 3, deltaY: 8 }), 'pan']
  ])('%s is a %s', (_, e, kind) => {
    expect(wheelOf(e).kind).toBe(kind);
  });

  it('zooms in on up, out on down', () => {
    const up = wheelOf(wheel({ ctrlKey: true, deltaY: -10 }));
    const down = wheelOf(wheel({ ctrlKey: true, deltaY: 10 }));

    expect(up.kind === 'zoom' && up.factor).toBeGreaterThan(1);
    expect(down.kind === 'zoom' && down.factor).toBeLessThan(1);
  });

  it('pans against the scroll, like a trackpad', () => {
    expect(wheelOf(wheel({ deltaX: 3, deltaY: 8 }))).toEqual({ kind: 'pan', dx: -3, dy: -8 });
  });
});

describe('percentOf', () => {
  it('rounds the scale', () => {
    expect(percentOf(0.3333)).toBe('33%');
  });
});

describe('canvasKeyOf', () => {
  it.each([
    [press({ key: '+', code: 'Equal', shiftKey: true }), CanvasKey.In],
    [press({ key: '=', code: 'Equal' }), CanvasKey.In],
    [press({ key: '=', code: 'Equal', metaKey: true }), CanvasKey.In],
    [press({ key: '-', code: 'Minus' }), CanvasKey.Out],
    [press({ key: '-', code: 'Minus', ctrlKey: true }), CanvasKey.Out],
    [press({ key: '0', code: 'Digit0' }), CanvasKey.Fit],
    [press({ key: '!', code: 'Digit1', shiftKey: true }), CanvasKey.Fit],
    [press({ key: ')', code: 'Digit0', shiftKey: true }), CanvasKey.Actual],
    [press({ key: 'Escape', code: 'Escape' }), CanvasKey.Close],
    [press({ key: 'a', code: 'KeyA' }), null]
  ])('%o', (e, key) => {
    expect(canvasKeyOf(e)).toBe(key);
  });
});

describe('groupBounds', () => {
  const at = (route: string, x: number, y: number) => ({ route, x, y, width: 100, height: 200 });

  it('wraps the page and every card of its tree', () => {
    const frames = [at('/', 0, 0), at('/', 0, 300), at('/', 0, 700), at('/a', 500, 0)];

    expect(groupBounds(frames, '/', 5000)).toEqual({ x: 0, y: 0, width: 100, height: 900 });
  });

  it('stops at the cards that fit within reach, so a tall tree stays readable', () => {
    const frames = [at('/', 0, 0), at('/', 0, 300), at('/', 0, 700), at('/', 0, 1100)];

    expect(groupBounds(frames, '/', 1000)).toEqual({ x: 0, y: 0, width: 100, height: 900 });
  });

  it('always keeps the page and the first card under it', () => {
    const frames = [at('/', 0, 0), at('/', 0, 5000)];

    expect(groupBounds(frames, '/', 100)).toEqual({ x: 0, y: 0, width: 100, height: 5200 });
  });

  it('is empty for a route with no frame', () => {
    expect(groupBounds([at('/', 0, 0)], '/x', 1000)).toBeNull();
  });
});

describe('glideView', () => {
  const from = { scale: 0.2, x: 0, y: 0 };
  const to = { scale: 0.6, x: -400, y: -200 };

  it('starts at the first view and ends at the second', () => {
    expect(glideView(from, to, 0)).toEqual(from);
    expect(glideView(from, to, 1)).toEqual(to);
  });

  it('eases out, so it is past halfway at half the time', () => {
    expect(glideView(from, to, 0.5).scale).toBeGreaterThan(0.4);
  });
});

describe('isTyping', () => {
  it('is true in a text input, a textarea and an editable element', () => {
    expect(isTyping({ tagName: 'INPUT' })).toBe(true);
    expect(isTyping({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTyping({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });

  it('is false anywhere else', () => {
    expect(isTyping({ tagName: 'DIV' })).toBe(false);
    expect(isTyping(null)).toBe(false);
  });
});

describe('glideView with a curve', () => {
  it('starts and ends in the same place whatever the curve', async () => {
    const { easeInOut, glideView } = await import('./canvas-view');
    const from = { scale: 1, x: 0, y: 0 };
    const to = { scale: 0.4, x: 500, y: 300 };

    expect(glideView(from, to, 0, easeInOut)).toEqual(from);
    expect(glideView(from, to, 1, easeInOut)).toEqual(to);
  });

  it('eases in and out: slow at the start, fast in the middle', async () => {
    const { easeInOut, easeOut, glideView } = await import('./canvas-view');
    const from = { scale: 1, x: 0, y: 0 };
    const to = { scale: 1, x: 1000, y: 0 };

    expect(glideView(from, to, 0.1, easeInOut).x).toBeLessThan(glideView(from, to, 0.1, easeOut).x);
  });
});

describe('viewChanged', () => {
  const at = { scale: 0.5, x: 10, y: 20 };
  const screen = { w: 1200, h: 800 };

  it('is false when the canvas only reports the same view again', () => {
    expect(viewChanged({ view: at, viewport: screen }, { view: { ...at }, viewport: { ...screen } })).toBe(false);
  });

  it('is true when the view pans, zooms or the screen resizes', () => {
    expect(viewChanged({ view: at, viewport: screen }, { view: { ...at, x: 11 }, viewport: screen })).toBe(true);
    expect(viewChanged({ view: at, viewport: screen }, { view: { ...at, scale: 0.6 }, viewport: screen })).toBe(true);
    expect(viewChanged({ view: at, viewport: screen }, { view: at, viewport: { w: 1000, h: 800 } })).toBe(true);
  });
});

describe('revealView', () => {
  const screen = { w: 1440, h: 864 };
  const insets = { top: 120, right: 48, bottom: 100, left: 48 };
  const poster = { x: 0, y: 0, width: 1080, height: 1350 };

  it('shows a big item whole inside the free area', () => {
    const next = revealView({ scale: 1, x: 300, y: 600 }, screen, poster, insets);

    expect(next.scale).toBeLessThan(1);
    expect(next.x).toBeGreaterThanOrEqual(insets.left);
    expect(next.y).toBeGreaterThanOrEqual(insets.top);
    expect(next.x + poster.width * next.scale).toBeLessThanOrEqual(screen.w - insets.right);
    expect(next.y + poster.height * next.scale).toBeLessThanOrEqual(screen.h - insets.bottom);
  });

  it('never zooms in beyond 100%', () => {
    const next = revealView({ scale: 0.1, x: 5000, y: 5000 }, screen, { x: 0, y: 0, width: 100, height: 80 }, insets);

    expect(next.scale).toBe(1);
  });

  it('leaves the camera alone when the item is already whole', () => {
    const view = { scale: 0.5, x: 200, y: 150 };

    expect(revealView(view, screen, { x: 0, y: 0, width: 400, height: 300 }, insets)).toBe(view);
  });

  it('fits an item that is whole but drawn too small to work on', () => {
    const view = { scale: 0.05, x: 600, y: 400 };
    const next = revealView(view, screen, { x: 0, y: 0, width: 1080, height: 1350 }, insets, WORKABLE_ZOOM);

    expect(next.scale).toBeGreaterThan(0.3);
  });

  it('keeps a whole item drawn at a workable size', () => {
    const view = { scale: 0.3, x: 200, y: 150 };

    expect(revealView(view, screen, { x: 0, y: 0, width: 400, height: 300 }, insets, WORKABLE_ZOOM)).toBe(view);
  });
});

describe('pinchView', () => {
  const view = { scale: 1, x: 0, y: 0 };

  it('zooms by how much the fingers moved apart, around their middle', () => {
    const next = pinchView(view, [{ x: 100, y: 100 }, { x: 200, y: 100 }], [{ x: 50, y: 100 }, { x: 250, y: 100 }]);

    expect(next.scale).toBe(2);
    expect({ x: (150 - next.x) / next.scale, y: (100 - next.y) / next.scale }).toEqual({ x: 150, y: 100 });
  });

  it('pans when both fingers move together', () => {
    const next = pinchView(view, [{ x: 100, y: 100 }, { x: 200, y: 100 }], [{ x: 130, y: 90 }, { x: 230, y: 90 }]);

    expect(next).toEqual({ scale: 1, x: 30, y: -10 });
  });

  it('keeps the world point under the middle of the fingers while both move', () => {
    const start = { scale: 0.5, x: 40, y: 20 };
    const from = [{ x: 100, y: 200 }, { x: 200, y: 200 }] as const;
    const to = [{ x: 120, y: 260 }, { x: 320, y: 260 }] as const;
    const world = { x: (150 - start.x) / start.scale, y: (200 - start.y) / start.scale };
    const next = pinchView(start, from, to);

    expect({ x: next.x + world.x * next.scale, y: next.y + world.y * next.scale }).toEqual({ x: 220, y: 260 });
  });

  it('stays within the zoom limits', () => {
    const next = pinchView(view, [{ x: 100, y: 100 }, { x: 101, y: 100 }], [{ x: 0, y: 100 }, { x: 1000, y: 100 }]);

    expect(next.scale).toBe(CANVAS_MAX_ZOOM);
  });

  it('leaves the view alone when the fingers start on one point', () => {
    expect(pinchView(view, [{ x: 5, y: 5 }, { x: 5, y: 5 }], [{ x: 0, y: 0 }, { x: 90, y: 90 }])).toEqual(view);
  });
});

describe('heldStill', () => {
  const was = { left: 500, top: 40, w: 800, h: 800 };

  it('keeps the page still on the screen when one edge moves', () => {
    expect(heldStill({ scale: 1, x: 100, y: 0 }, was, { ...was, left: 600, w: 700 })).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('carries the page along when the whole frame moves', () => {
    expect(heldStill({ scale: 1, x: 100, y: 0 }, was, { ...was, left: 50, w: 808 })).toEqual({ scale: 1, x: 100, y: 0 });
  });
});
