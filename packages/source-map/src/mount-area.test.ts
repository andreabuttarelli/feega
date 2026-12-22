import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { areaCss, extentOf, fixedOf } from './mount-area.js';

type Rect = { left: number; top: number; right: number; bottom: number };

function cellWith(html: string, rects: Record<string, Rect>) {
  const doc = new JSDOM(`<!doctype html><body><div data-feega-variant="A">${html}</div></body>`).window.document;
  const cell = doc.querySelector('[data-feega-variant]')!;
  const boxOf = (rect: Rect) => ({ ...rect, width: rect.right - rect.left, height: rect.bottom - rect.top, x: rect.left, y: rect.top, toJSON: () => ({}) });
  [cell, ...cell.querySelectorAll('*')].forEach((el) => {
    const key = el.getAttribute('data-box') ?? 'cell';
    el.getBoundingClientRect = () => boxOf(rects[key] ?? { left: 0, top: 0, right: 0, bottom: 0 });
  });

  return cell;
}

describe('which sides of the area the editor fixed', () => {
  it('reads them from the address', () => {
    expect(fixedOf('?row=1&fixw=1')).toEqual({ w: true, h: false });
    expect(fixedOf('?fixw=1&fixh=1')).toEqual({ w: true, h: true });
    expect(fixedOf('?row=1')).toEqual({ w: false, h: false });
  });
});

describe('the layout of a fixed area', () => {
  it('adds nothing for a component that hugs', () => {
    expect(areaCss({ w: false, h: false })).toBe('');
  });

  it('gives the cells the whole viewport width and cuts the width, when only the width is fixed', () => {
    const css = areaCss({ w: true, h: false });

    expect(css).toContain('width:100vw');
    expect(css).toContain('overflow-x:clip');
    expect(css).not.toContain('100vh');
    expect(css).not.toContain('overflow-y:clip');
  });

  it('gives the cells the whole viewport height and cuts the height, when only the height is fixed', () => {
    const css = areaCss({ w: false, h: true });

    expect(css).toContain('height:100vh');
    expect(css).toContain('overflow-y:clip');
    expect(css).not.toContain('100vw');
  });

  it('removes the padding of the canvas so the area is the viewport', () => {
    expect(areaCss({ w: true, h: true })).toContain('padding:0!important');
  });
});

describe('how far a component reaches inside its container', () => {
  it('measures from the container corner to the farthest edge of the component and what is in it', () => {
    const cell = cellWith('<section data-box="root"><i data-box="far"></i></section><span data-box="name"></span>', {
      cell: { left: 10, top: 20, right: 500, bottom: 400 },
      root: { left: 10, top: 20, right: 200, bottom: 120 },
      far: { left: 50, top: 30, right: 320, bottom: 90 },
      name: { left: 10, top: 380, right: 60, bottom: 396 }
    });

    expect(extentOf(cell)).toEqual({ width: 310, height: 100 });
  });

  it('counts what is inside the host of a component that is not React, not the host itself', () => {
    const cell = cellWith('<div data-feega-host data-box="host"><b data-box="child"></b></div>', {
      cell: { left: 0, top: 0, right: 400, bottom: 300 },
      host: { left: 0, top: 0, right: 400, bottom: 300 },
      child: { left: 0, top: 0, right: 120, bottom: 40 }
    });

    expect(extentOf(cell)).toEqual({ width: 120, height: 40 });
  });

  it('is empty for a container with nothing in it', () => {
    expect(extentOf(cellWith('', {}))).toEqual({ width: 0, height: 0 });
  });
});
