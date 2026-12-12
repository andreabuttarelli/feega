import { describe, expect, it } from 'vitest';
import { Handle, MIN_SIDE, PickKind, freeBox, pickDevice, placedFrames, resizedBox, sizeOfBox } from './flow-boxes';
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

describe('pickDevice', () => {
  const desktop = { key: '/::desktop', box: { x: 0, y: 0, w: 1440, h: 900 } };

  it('creates a phone frame from the desktop frame, beside it', () => {
    expect(pickDevice(desktop, [], Size.Phone, [], '/')).toEqual({ kind: PickKind.Create, key: '/::phone', size: Size.Phone });
    expect(freeBox(desktop.box, Size.Phone, [desktop.box])).toMatchObject({ x: 1600, y: 0, w: 390, h: 844 });
  });

  it('selects the frame that already has the size', () => {
    const phone = { key: '/::phone', box: { x: 9, y: 9, w: 390, h: 844 } };

    expect(pickDevice(desktop, [phone], Size.Phone, ['/::phone'], '/')).toEqual({ kind: PickKind.Select, key: '/::phone', size: Size.Phone });
  });

  it('selects an existing frame of that name that was resized, instead of a duplicate', () => {
    const resized = { key: '/::phone', box: { x: 9, y: 9, w: 500, h: 700 } };

    expect(pickDevice(desktop, [resized], Size.Phone, ['/::phone'], '/').kind).toBe(PickKind.Select);
  });

  it('turns a phone frame back into desktop when no frame is desktop', () => {
    const phone = { key: '/::phone', box: { x: 9, y: 9, w: 390, h: 844 } };

    expect(pickDevice(phone, [], Size.Desktop, [], '/')).toEqual({ kind: PickKind.Snap, key: '/::phone', size: Size.Desktop });
  });

  it('knows the size of a preset box', () => {
    expect(sizeOfBox({ w: 768, h: 1024 })).toBe(Size.Tablet);
    expect(sizeOfBox({ w: 700, h: 1024 })).toBeNull();
  });
});

describe('freeBox', () => {
  const source = { x: 0, y: 0, w: 1440, h: 900 };
  const intersects = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('takes the spot beside the source when it is free', () => {
    expect(freeBox(source, Size.Tablet, [source])).toMatchObject({ x: 1600, y: 0, w: 768, h: 1024 });
  });

  it('never lands on a neighbour', () => {
    const blog = { x: 1500, y: 0, w: 1440, h: 900 };
    const below = { x: 0, y: 1000, w: 1440, h: 900 };
    const box = freeBox(source, Size.Phone, [source, blog, below]);

    expect(intersects(box, blog) || intersects(box, below) || intersects(box, source)).toBe(false);
    expect([box.w, box.h]).toEqual([390, 844]);
  });
});
