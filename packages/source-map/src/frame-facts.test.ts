import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { contrastOf, measureFrame } from './frame-facts.js';

type Box = { left: number; top: number; width: number; height: number };

function frame(html: string, boxes: Record<string, Box> = {}, size = { width: 1080, height: 1350 }) {
  const win = new JSDOM(`<!doctype html><body><div id="root">${html}</div></body>`).window;
  const at = (id: string): Box => boxes[id] ?? { left: 0, top: 0, width: 100, height: 40 };
  win.document.querySelectorAll('*').forEach((el) => {
    const box = at(el.id);
    el.getBoundingClientRect = () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height }) as DOMRect;
  });

  return measureFrame(win as unknown as Window, size);
}

const FRAME = 'width:1080px;height:1350px;background:#ffffff;color:#111111;position:relative;';
const kinds = (facts: { kind: string }[]) => facts.map((one) => one.kind);

describe('frame facts: text that is too small', () => {
  it('reports text under 24px on a 1080px wide frame', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><p id="a" style="font-size:20px">Small print</p></div>`, { f: { left: 0, top: 0, width: 1080, height: 1350 } });

    expect(facts).toEqual([{ kind: 'small-text', text: 'Small print', fontPx: 20, minPx: 24 }]);
  });

  it('does not report text at or above the limit', () => {
    expect(frame(`<div id="f" style="${FRAME}"><p style="font-size:24px">Fine</p><p style="font-size:64px">Fine</p></div>`)).toEqual([]);
  });

  it('scales the limit with the width of the frame', () => {
    const wide = frame(`<div id="f" style="${FRAME}"><p style="font-size:26px">Link card</p></div>`, {}, { width: 1200, height: 630 });

    expect(wide).toEqual([{ kind: 'small-text', text: 'Link card', fontPx: 26, minPx: 26.7 }]);
  });

  it('ignores an element that holds no text of its own', () => {
    expect(frame(`<div id="f" style="${FRAME}"><div style="font-size:10px"><span style="font-size:30px">Big</span></div></div>`)).toEqual([]);
  });
});

describe('frame facts: text cut or outside the frame', () => {
  it('reports text that sticks out of the frame, and on which side', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><h1 id="h" style="font-size:90px">Headline</h1></div>`, { f: { left: 0, top: 0, width: 1080, height: 1350 }, h: { left: 700, top: 100, width: 600, height: 100 } });

    expect(facts).toEqual([{ kind: 'outside-frame', text: 'Headline', sides: ['right'] }]);
  });

  it('reports text cut by a parent that hides its overflow', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><div id="box" style="overflow:hidden"><h1 id="h" style="font-size:90px">Headline</h1></div></div>`, {
      f: { left: 0, top: 0, width: 1080, height: 1350 },
      box: { left: 0, top: 0, width: 300, height: 100 },
      h: { left: 0, top: 0, width: 500, height: 100 }
    });

    expect(facts).toEqual([{ kind: 'cut-text', text: 'Headline' }]);
  });

  it('is quiet about text that sits inside the frame', () => {
    expect(frame(`<div id="f" style="${FRAME}"><h1 id="h" style="font-size:90px">Headline</h1></div>`, { f: { left: 0, top: 0, width: 1080, height: 1350 }, h: { left: 96, top: 100, width: 600, height: 100 } })).toEqual([]);
  });
});

describe('frame facts: contrast', () => {
  it('reports grey text on a white frame, with the ratio and the least it should have', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><p style="font-size:40px;color:#bbbbbb">Pale</p></div>`);

    expect(kinds(facts)).toEqual(['low-contrast']);
    expect(facts[0]).toMatchObject({ text: 'Pale', minRatio: 3, color: 'rgb(187, 187, 187)', background: 'rgb(255, 255, 255)' });
    expect((facts[0] as unknown as { ratio: number }).ratio).toBeCloseTo(1.9, 1);
  });

  it('asks for less contrast from very large text', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><p style="font-size:96px;color:#8a8a8a">Large</p></div>`);

    expect(facts).toEqual([]);
  });

  it('uses the nearest background it can read, not the page behind', () => {
    const facts = frame(`<div id="f" style="${FRAME}"><div style="background:#000000"><p style="font-size:40px;color:#222222">Dark on dark</p></div></div>`);

    expect(kinds(facts)).toEqual(['low-contrast']);
  });

  it('says nothing about text over an image or a gradient, which it cannot read', () => {
    expect(frame(`<div id="f" style="${FRAME}background-image:linear-gradient(#000,#fff)"><p style="font-size:40px;color:#bbbbbb">Over a gradient</p></div>`)).toEqual([]);
  });
});

describe('contrast ratio', () => {
  it('is 21 for black on white and 1 for the same colour', () => {
    expect(contrastOf([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastOf([10, 20, 30], [10, 20, 30])).toBe(1);
  });
});
