import { describe, expect, it } from 'vitest';
import { emptyFlowLayout, parseFlowLayout, serializeFlowLayout } from './flow-layout-file';

describe('flow layout file', () => {
  it('a missing or broken file is an empty layout', () => {
    expect(parseFlowLayout('')).toEqual(emptyFlowLayout());
    expect(parseFlowLayout('{"v":9}')).toEqual(emptyFlowLayout());
  });

  it('keeps boxes, devices and hidden frames through a round trip', () => {
    const layout = { v: 1, boxes: { '/::desktop': { x: 10, y: 20, w: 800, h: 600 } }, devices: { '/': ['phone'] }, hidden: ['/about::desktop'], copies: ['/about::copy-1'], full: ['/::desktop'] };

    expect(parseFlowLayout(serializeFlowLayout(layout))).toEqual(layout);
  });

  it('drops boxes that are not finite or have no size', () => {
    const text = JSON.stringify({ v: 1, boxes: { a: { x: 1, y: 2, w: 0, h: 5 }, b: { x: 1, y: 2, w: 3, h: 4 }, c: 'no' } });

    expect(Object.keys(parseFlowLayout(text).boxes)).toEqual(['b']);
  });
});
