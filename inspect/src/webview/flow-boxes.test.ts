import { describe, expect, it } from 'vitest';
import { Handle, MIN_SIDE, cleared, deviceKey, freeBox, presetOf, placedFrames, resizedBox, sizeOfBox, variantIdOf, variantKey } from './flow-boxes';
import type { CanvasFrame } from './canvas-layout';
import { Size } from './sizes';

const frame = (key: string, x = 0): CanvasFrame => ({ key, route: '/', size: Size.Desktop, dynamic: false, target: '/', x, y: 0, width: 1440, height: 900, pageHeight: 900 });

describe('placedFrames', () => {
  it('moves only frames with a saved box and keeps the auto place of the rest', () => {
    const out = placedFrames([frame('a', 5), frame('b', 7)], { a: { x: 100, y: 50, w: 500, h: 400 } }, []);

    expect(out.map((f) => [f.x, f.y, f.width, f.height])).toEqual([[100, 50, 500, 400], [7, 0, 1440, 900]]);
  });

  it('drops hidden frames', () => {
    expect(placedFrames([frame('a'), frame('b')], {}, ['a']).map((f) => f.key)).toEqual(['b']);
  });
});

describe('resizedBox', () => {
  const box = { x: 100, y: 100, w: 800, h: 600 };

  it('a corner changes both sides and the opposite corner stays', () => {
    expect(resizedBox(box, Handle.NorthWest, -50, -40)).toEqual({ x: 50, y: 60, w: 850, h: 640 });
  });

  it('a side changes one dimension', () => {
    expect(resizedBox(box, Handle.East, 30, 99)).toEqual({ ...box, w: 830 });
  });

  it('never goes under the minimum and the anchored edge stays put', () => {
    expect(resizedBox(box, Handle.West, 900, 0)).toEqual({ x: 100 + 800 - MIN_SIDE, y: 100, w: MIN_SIDE, h: 600 });
  });
});

describe('sizeOfBox', () => {
  it('knows the size of a preset box', () => {
    expect(sizeOfBox({ w: 768, h: 1024 })).toBe(Size.Tablet);
    expect(sizeOfBox({ w: 700, h: 1024 })).toBeNull();
  });
});

describe('freeBox', () => {
  const source = { x: 0, y: 0, w: 1440, h: 900 };
  const intersects = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('takes the spot beside the source when it is free', () => {
    expect(freeBox(source, presetOf(Size.Tablet), [source])).toMatchObject({ x: 1800, y: 0, w: 768, h: 1024 });
  });

  it('never lands on a neighbour', () => {
    const blog = { x: 1500, y: 0, w: 1440, h: 900 };
    const below = { x: 0, y: 1000, w: 1440, h: 900 };
    const box = freeBox(source, presetOf(Size.Phone), [source, blog, below]);

    expect(intersects(box, blog) || intersects(box, below) || intersects(box, source)).toBe(false);
    expect([box.w, box.h]).toEqual([390, 844]);
  });
});

describe('copies', () => {
  it('a copy is a frame of the same page with its own box', () => {
    const out = placedFrames([frame('/::desktop')], { '/::copy-1': { x: 9, y: 9, w: 400, h: 400 } }, [], ['/::copy-1']);

    expect(out.map((f) => [f.key, f.route, f.x, f.width])).toEqual([['/::desktop', '/', 0, 1440], ['/::copy-1', '/', 9, 400]]);
  });

  it('every added device is its own frame, even at the same size', () => {
    const first = deviceKey('/', []);
    const second = deviceKey('/', [first]);
    const boxes = { [first]: { x: 1600, y: 0, w: 390, h: 844 }, [second]: { x: 2100, y: 0, w: 390, h: 844 } };
    const out = placedFrames([frame('/::desktop')], boxes, [], [first, second]);

    expect(out.map((f) => [f.key, f.route, f.width])).toEqual([['/::desktop', '/', 1440], [first, '/', 390], [second, '/', 390]]);
    expect(first).not.toBe(second);
  });

  it('numbers device frames per page', () => {
    expect(deviceKey('/about', ['/::device-4', '/about::device-2'])).toBe('/about::device-3');
    expect(deviceKey('/', [])).toBe('/::device-1');
  });

  it('a variant copy carries the id of its page variant', () => {
    const key = variantKey('/about', 'variant-a');

    expect(variantIdOf(key)).toBe('variant-a');
    expect(variantIdOf('/about::device-1')).toBeNull();
    expect(variantIdOf('/about::desktop')).toBeNull();
  });
});

describe('cleared', () => {
  it('moves only the frames a grown one would cover', () => {
    const out = cleared([{ ...frame('a'), width: 2000 }, frame('b', 2100), frame('c', 9000)], ['a']);

    expect(out.find((f) => f.key === 'b')!.x).toBeGreaterThanOrEqual(2360);
    expect(out.find((f) => f.key === 'c')!.x).toBe(9000);
  });
});
