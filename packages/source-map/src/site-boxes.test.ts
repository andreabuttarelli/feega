import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { boxesOf } from './site-boxes.js';

const HERO = 'src/lib/Hero.svelte:4:1';

describe('boxesOf', () => {
  it('places the element that grows with the screen height', () => {
    const win = new JSDOM(`<!doctype html><body><section data-feega-src="${HERO}"></section></body>`).window as unknown as Window;
    win.document.querySelector('section')!.getBoundingClientRect = () => ({ left: 0, top: 56, width: 1440, height: 4458 }) as DOMRect;
    const report = { errors: [], links: [], overflow: { elements: [] }, clipped: [], design: { viewportTied: [{ src: HERO, tag: 'section', growth: 400 }] } };

    expect(boxesOf(win, report)).toEqual({ [HERO]: { x: 0, y: 56, w: 1440, h: 4458 } });
  });
});
