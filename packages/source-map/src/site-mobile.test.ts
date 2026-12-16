import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { clippedOf, overflowOf } from './site-mobile.js';

const VIEW = 390;
const RULES = { tolerance: 2, maxElements: 5 };

type Box = { left?: number; right?: number; width?: number };

function pageOf(body: string, boxes: Record<string, Box> = {}, doc: { scrollWidth?: number } = {}) {
  const win = new JSDOM(`<!doctype html><body>${body}</body>`, { pretendToBeVisual: true }).window as unknown as Window;
  Object.defineProperty(win, 'innerWidth', { value: VIEW });
  Object.defineProperty(win.document.documentElement, 'scrollWidth', { value: doc.scrollWidth ?? VIEW });
  for (const [id, box] of Object.entries(boxes)) {
    const el = win.document.getElementById(id)!;
    const left = box.left ?? 0;
    const right = box.right ?? left + (box.width ?? 100);
    el.getBoundingClientRect = () => ({ left, right, top: 0, bottom: 20, width: right - left, height: 20, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
  }

  return win;
}

describe('overflowOf', () => {
  it('finds nothing in a page that fits', () => {
    const win = pageOf('<div id="a" data-feega-src="src/A.tsx:1:1"></div>', { a: { left: 0, right: VIEW } });

    expect(overflowOf(win, RULES)).toEqual({ page: null, elements: [] });
  });

  it('reports the page that scrolls sideways', () => {
    const win = pageOf('<p></p>', {}, { scrollWidth: 620 });

    expect(overflowOf(win, RULES).page).toEqual({ scrollWidth: 620, width: VIEW });
  });

  it('forgives a pixel or two', () => {
    const win = pageOf('<p></p>', {}, { scrollWidth: VIEW + 2 });

    expect(overflowOf(win, RULES).page).toBeNull();
  });

  it('does not call it a scrolling page when the root clips sideways', () => {
    const win = pageOf('<p></p>', {}, { scrollWidth: 620 });
    win.document.body.style.overflowX = 'hidden';

    expect(overflowOf(win, RULES).page).toBeNull();
  });

  it('names the element that spills out and where it was written', () => {
    const win = pageOf('<section id="a" data-feega-src="src/Hero.tsx:8:3"><img id="b" data-feega-src="src/Hero.tsx:9:5"></section>', { a: { left: 0, right: 380 }, b: { left: 20, right: 540 } });

    expect(overflowOf(win, RULES).elements).toEqual([{ src: 'src/Hero.tsx:9:5', tag: 'img', overflow: 150 }]);
  });

  it('keeps only the outermost element of a spill', () => {
    const win = pageOf('<section id="a" data-feega-src="src/A.tsx:1:1"><div id="b" data-feega-src="src/A.tsx:2:1"></div></section>', { a: { left: 0, right: 600 }, b: { left: 0, right: 590 } });

    expect(overflowOf(win, RULES).elements.map((e) => e.src)).toEqual(['src/A.tsx:1:1']);
  });

  it('leaves out what sits inside a box that scrolls or clips', () => {
    const win = pageOf('<div id="a" style="overflow-x:auto"><div id="b" data-feega-src="src/A.tsx:2:1"></div></div>', { a: { left: 0, right: 380 }, b: { left: 0, right: 900 } });

    expect(overflowOf(win, RULES).elements).toEqual([]);
  });

  it('leaves out what waits off screen, like a drawer', () => {
    const win = pageOf('<nav id="a" data-feega-src="src/Nav.tsx:1:1"></nav><nav id="b" data-feega-src="src/Nav.tsx:2:1"></nav>', { a: { left: VIEW + 40, right: VIEW + 340 }, b: { left: -340, right: -40 } });

    expect(overflowOf(win, RULES).elements).toEqual([]);
  });

  it('leaves out fixed and hidden elements', () => {
    const win = pageOf('<div id="a" style="position:fixed"></div><div id="b" style="display:none"></div>', { a: { left: 0, right: 700 }, b: { left: 0, right: 700 } });

    expect(overflowOf(win, RULES).elements).toEqual([]);
  });

  it('lists the worst first and stops at the cap', () => {
    const body = Array.from({ length: 4 }, (_, i) => `<i id="e${i}" data-feega-src="src/A.tsx:${i}:1"></i>`).join('');
    const boxes = Object.fromEntries([0, 1, 2, 3].map((i) => [`e${i}`, { left: 0, right: VIEW + 10 * (i + 1) }]));
    const found = overflowOf(pageOf(body, boxes), { tolerance: 2, maxElements: 2 }).elements;

    expect(found.map((e) => e.overflow)).toEqual([40, 30]);
  });
});

describe('clippedOf', () => {
  const clipped = (style: string, sizes: { scroll: number; client: number }) => {
    const win = pageOf(`<h1 id="a" data-feega-src="src/Title.tsx:4:3" style="${style}">A very long headline</h1>`);
    const el = win.document.getElementById('a')!;
    Object.defineProperty(el, 'scrollWidth', { value: sizes.scroll });
    Object.defineProperty(el, 'clientWidth', { value: sizes.client });

    return clippedOf(win, RULES);
  };

  it('finds text that a hidden overflow cuts off', () => {
    expect(clipped('overflow-x:hidden', { scroll: 300, client: 200 })).toEqual([{ src: 'src/Title.tsx:4:3', tag: 'h1', text: 'A very long headline', overflow: 100 }]);
  });

  it('leaves out an ellipsis, which is on purpose', () => {
    expect(clipped('overflow-x:hidden;text-overflow:ellipsis', { scroll: 300, client: 200 })).toEqual([]);
  });

  it('leaves out text that fits', () => {
    expect(clipped('overflow-x:hidden', { scroll: 201, client: 200 })).toEqual([]);
  });

  it('leaves out a box that scrolls', () => {
    expect(clipped('overflow-x:auto', { scroll: 300, client: 200 })).toEqual([]);
  });

  const hiddenCaption = (style: string, inner = 'Caption text') => {
    const win = pageOf(`<figure><figcaption id="a" style="${style}">${inner}</figcaption></figure>`);
    const el = win.document.getElementById('a')!;
    Object.defineProperty(el, 'scrollWidth', { value: 300 });
    Object.defineProperty(el, 'clientWidth', { value: 1 });

    return clippedOf(win, RULES);
  };

  it('leaves out screen-reader-only text hidden by clip-path', () => {
    expect(hiddenCaption('position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:-1px')).toEqual([]);
  });

  it('leaves out screen-reader-only text hidden by clip', () => {
    expect(hiddenCaption('position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)')).toEqual([]);
  });

  it('leaves out text inside a screen-reader-only box', () => {
    const win = pageOf('<div style="position:absolute;width:1px;height:1px;overflow:hidden"><p id="a" style="overflow-x:hidden">Caption text</p></div>');
    const el = win.document.getElementById('a')!;
    Object.defineProperty(el, 'scrollWidth', { value: 300 });
    Object.defineProperty(el, 'clientWidth', { value: 200 });

    expect(clippedOf(win, RULES)).toEqual([]);
  });

  it('leaves out aria-hidden text', () => {
    const win = pageOf('<span id="a" aria-hidden="true" style="overflow-x:hidden">Decor</span>');
    const el = win.document.getElementById('a')!;
    Object.defineProperty(el, 'scrollWidth', { value: 300 });
    Object.defineProperty(el, 'clientWidth', { value: 200 });

    expect(clippedOf(win, RULES)).toEqual([]);
  });

  it('still finds a narrow box that is not hidden', () => {
    expect(clipped('width:100px;overflow-x:hidden', { scroll: 300, client: 100 })).toHaveLength(1);
  });
});
