import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { outlineOf } from './outline.js';

type Box = { x: number; y: number; w: number; h: number };

function pageOf(body: string, boxes: Record<string, Box>) {
  const win = new JSDOM(`<!doctype html><title>Shop</title><body style="font-family: Inter, sans-serif">${body}</body>`, { pretendToBeVisual: true }).window as unknown as Window;
  Object.defineProperty(win, 'innerWidth', { value: 1280 });
  Object.defineProperty(win, 'innerHeight', { value: 800 });
  Object.defineProperty(win.document.documentElement, 'scrollHeight', { value: 2000 });
  for (const [id, box] of Object.entries(boxes)) {
    win.document.getElementById(id)!.getBoundingClientRect = () => ({ left: box.x, top: box.y, width: box.w, height: box.h, right: box.x + box.w, bottom: box.y + box.h, x: box.x, y: box.y, toJSON: () => ({}) }) as DOMRect;
  }

  return win;
}

const RULES = { cap: 80 };

describe('outlineOf', () => {
  it('describes a heading with role, text, box, colours, font and source', () => {
    const win = pageOf('<h1 id="t" data-feega-src="src/Hero.svelte:4:2" style="color: rgb(17, 17, 17); background-color: rgb(255, 255, 255); font: 700 48px/56px Inter, sans-serif">Plan your launch</h1>', { t: { x: 320, y: 96, w: 640, h: 56 } });

    const { elements } = outlineOf(win, RULES);

    expect(elements).toEqual([
      {
        role: 'heading',
        level: 1,
        text: 'Plan your launch',
        box: { x: 320, y: 96, w: 640, h: 56 },
        color: 'rgb(17, 17, 17)',
        background: 'rgb(255, 255, 255)',
        font: { family: 'Inter', size: 48, weight: '700', line: 56 },
        src: 'src/Hero.svelte:4:2'
      }
    ]);
  });

  it('takes the background from the nearest painted ancestor', () => {
    const win = pageOf('<section id="s" style="background-color: rgb(10, 20, 30)"><p id="p" style="color: rgb(200, 200, 200)">Calm</p></section>', { s: { x: 0, y: 0, w: 100, h: 100 }, p: { x: 0, y: 0, w: 50, h: 20 } });

    const paragraph = outlineOf(win, RULES).elements.find((e) => e.text === 'Calm');

    expect(paragraph?.background).toBe('rgb(10, 20, 30)');
  });

  it('names links, buttons, images and fields', () => {
    const win = pageOf('<a id="a" href="/x">Go</a><button id="b">Buy</button><img id="i" alt="Logo" src="x.png"><input id="f" placeholder="Email">', {
      a: { x: 0, y: 0, w: 20, h: 20 },
      b: { x: 0, y: 30, w: 40, h: 20 },
      i: { x: 0, y: 60, w: 40, h: 40 },
      f: { x: 0, y: 110, w: 200, h: 30 }
    });

    expect(outlineOf(win, RULES).elements.map((e) => [e.role, e.text])).toEqual([
      ['link', 'Go'],
      ['button', 'Buy'],
      ['image', 'Logo'],
      ['field', 'Email']
    ]);
  });

  it('leaves out what a visitor cannot see', () => {
    const win = pageOf('<p id="a">Shown</p><p id="b" style="display: none">Gone</p><p id="c" style="visibility: hidden">Ghost</p><p id="d">Flat</p>', {
      a: { x: 0, y: 0, w: 50, h: 20 },
      b: { x: 0, y: 0, w: 50, h: 20 },
      c: { x: 0, y: 0, w: 50, h: 20 },
      d: { x: 0, y: 0, w: 0, h: 0 }
    });

    expect(outlineOf(win, RULES).elements.map((e) => e.text)).toEqual(['Shown']);
  });

  it('keeps the first elements and counts the rest', () => {
    const rows = Array.from({ length: 5 }, (_, i) => `<p id="p${i}">Row ${i}</p>`).join('');
    const win = pageOf(rows, Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`p${i}`, { x: 0, y: i * 20, w: 50, h: 20 }])));

    const out = outlineOf(win, { cap: 3 });

    expect(out.elements.map((e) => e.text)).toEqual(['Row 0', 'Row 1', 'Row 2']);
    expect(out.omitted).toBe(2);
  });

  it('reports the page size and title', () => {
    const win = pageOf('<p id="a">Hi</p>', { a: { x: 0, y: 0, w: 10, h: 10 } });

    expect(outlineOf(win, RULES).page).toEqual({ title: 'Shop', width: 1280, height: 2000, viewportHeight: 800 });
  });
});
