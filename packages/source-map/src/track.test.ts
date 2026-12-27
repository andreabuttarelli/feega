import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { previewEdit } from './runtime.js';
import { trackRects } from './track.js';

const SOURCE = 'src/Hero.svelte:2:3';

function pageWithLayout() {
  const win = new JSDOM(`<body><h1 data-feega-src="${SOURCE}">Title</h1></body>`).window;
  const frames: (() => void)[] = [];
  Object.assign(win, { requestAnimationFrame: (run: () => void) => frames.push(run), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    const font = win.getComputedStyle(this).fontSize;
    const size = font.endsWith('px') ? parseFloat(font) : 16;
    return { x: 0, y: 0, width: 100, height: size * 1.5, top: 0, left: 0, right: 100, bottom: size * 1.5, toJSON() {} } as DOMRect;
  };
  const flushFrame = () => frames.splice(0).forEach((f) => f());
  return { win, flushFrame };
}

describe('the outline follows the element', () => {
  it('a font size preview re-sends the taller rect within one frame', async () => {
    const { win, flushFrame } = pageWithLayout();
    const sent: { slot: string; rect: { height: number } | null }[] = [];
    const tracker = trackRects(win, (slot, rect) => sent.push({ slot, rect }));
    tracker.follow('selected', SOURCE);
    flushFrame();

    previewEdit(win.document, { source: SOURCE, style: { fontSize: '40px' } });
    await Promise.resolve();
    flushFrame();

    expect(sent.map((s) => s.rect?.height)).toEqual([24, 60]);
  });

  it('an element replaced by hot reload is found again by its source', async () => {
    const { win, flushFrame } = pageWithLayout();
    const sent: (number | undefined)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.height));
    tracker.follow('selected', SOURCE);
    flushFrame();

    win.document.body.innerHTML = `<h1 data-feega-src="${SOURCE}" style="font-size: 20px">Title</h1>`;
    await Promise.resolve();
    flushFrame();

    expect(sent).toEqual([24, 30]);
  });
});

describe('scroll, including a box that scrolls on its own', () => {
  it('sends the element where it sits now, so a badge can leave the screen with it', () => {
    const win = new JSDOM(`<body><div id="box"><h1 data-feega-src="${SOURCE}">Title</h1></div></body>`).window;
    const frames: (() => void)[] = [];
    let shift = 0;
    Object.assign(win, { requestAnimationFrame: (run: () => void) => frames.push(run), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
    win.HTMLElement.prototype.getBoundingClientRect = function () {
      return { x: 4, y: 80 - shift, width: 100, height: 20, top: 80 - shift, left: 4, right: 104, bottom: 100 - shift, toJSON() {} } as DOMRect;
    };
    const sent: number[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.y ?? -1));
    tracker.follow('problem:a', SOURCE);
    frames.splice(0).forEach((f) => f());

    shift = 50;
    win.document.getElementById('box')!.dispatchEvent(new win.Event('scroll'));
    frames.splice(0).forEach((f) => f());
    shift = 200;
    win.dispatchEvent(new win.Event('scroll'));
    frames.splice(0).forEach((f) => f());

    expect(sent).toEqual([80, 30, -120]);
  });
});

describe('a repeated element', () => {
  it('follows the instance it was given, not the first one', () => {
    const win = new JSDOM(`<body>${[10, 20, 30].map((h) => `<li data-feega-src="${SOURCE}" data-h="${h}">x</li>`).join('')}</body>`).window;
    const frames: (() => void)[] = [];
    Object.assign(win, { requestAnimationFrame: (run: () => void) => frames.push(run), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
    win.HTMLElement.prototype.getBoundingClientRect = function () {
      const height = Number(this.getAttribute('data-h'));
      return { x: 0, y: 0, width: 100, height, top: 0, left: 0, right: 100, bottom: height, toJSON() {} } as DOMRect;
    };
    const sent: (number | undefined)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.height));
    tracker.follow('selected', SOURCE, 2);
    frames.splice(0).forEach((f) => f());

    expect(sent).toEqual([30]);
  });
});

describe('a source without a column', () => {
  it('follows the element on that line', () => {
    const { win, flushFrame } = pageWithLayout();
    const sent: (number | undefined)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.height));

    tracker.follow('review', 'src/Hero.svelte:2:0');
    flushFrame();

    expect(sent).toEqual([24]);
  });

  it('prefers the exact column when the line has two elements', () => {
    const win = new JSDOM('<body><i data-feega-src="a.svelte:2:3" data-h="10">x</i><b data-feega-src="a.svelte:2:9" data-h="20">y</b></body>').window;
    const frames: (() => void)[] = [];
    Object.assign(win, { requestAnimationFrame: (run: () => void) => frames.push(run), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
    win.HTMLElement.prototype.getBoundingClientRect = function () {
      const height = Number(this.getAttribute('data-h'));
      return { x: 0, y: 0, width: 100, height, top: 0, left: 0, right: 100, bottom: height, toJSON() {} } as DOMRect;
    };
    const sent: (number | undefined)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.height));

    tracker.follow('review', 'a.svelte:2:9');
    frames.splice(0).forEach((f) => f());

    expect(sent).toEqual([20]);
  });

  it.each([['(page):0:0'], ['(html):0:0']])('the %s root is followed, not reported as gone', (source) => {
    const { win, flushFrame } = pageWithLayout();
    const sent: ({ height: number } | null)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect));
    tracker.follow('selected', source);
    flushFrame();

    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toBeNull();
  });
});

describe('an element that is only pushed', () => {
  it('is measured again when the page grows with no change in the document', () => {
    const win = new JSDOM(`<body><h1 data-feega-src="${SOURCE}">Title</h1></body>`).window;
    const frames: (() => void)[] = [];
    const observed = new Map<Element, () => void>();
    let top = 80;
    Object.assign(win, {
      requestAnimationFrame: (run: () => void) => frames.push(run),
      ResizeObserver: class {
        constructor(private run: () => void) {}
        observe(el: Element) {
          observed.set(el, this.run);
        }
        unobserve(el: Element) {
          observed.delete(el);
        }
      }
    });
    win.HTMLElement.prototype.getBoundingClientRect = () => ({ x: 4, y: top, width: 100, height: 20 }) as DOMRect;
    const sent: number[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.y ?? -1));
    tracker.follow('check:a', SOURCE);
    frames.splice(0).forEach((f) => f());

    top = 170;
    observed.get(win.document.body)?.();
    frames.splice(0).forEach((f) => f());

    expect(sent).toEqual([80, 170]);
  });

  it('is found by a selector too', () => {
    const { win, flushFrame } = pageWithLayout();
    const sent: (number | undefined)[] = [];
    const tracker = trackRects(win, (_, rect) => sent.push(rect?.height));

    tracker.follow('agent:lead', null, 0, 'h1');
    tracker.follow('agent:lost', null, 0, '#gone');
    tracker.follow('agent:broken', null, 0, '((');
    flushFrame();

    expect(sent).toEqual([24, undefined, undefined]);
  });
});

describe('many followed elements', () => {
  const SLOTS = 40;
  const BODY = 1;
  const sources = Array.from({ length: SLOTS }, (_, i) => `src/Card.svelte:${i + 1}:3`);

  function crowdedPage() {
    const win = new JSDOM(`<body>${sources.map((s) => `<p data-feega-src="${s}">x</p>`).join('')}</body>`).window;
    const frames: (() => void)[] = [];
    const observed = new Set<Element>();
    Object.assign(win, {
      requestAnimationFrame: (run: () => void) => frames.push(run),
      ResizeObserver: class {
        observe(el: Element) {
          observed.add(el);
        }
        unobserve(el: Element) {
          observed.delete(el);
        }
        disconnect() {
          observed.clear();
        }
      }
    });
    let lookups = 0;
    const query = win.document.querySelectorAll.bind(win.document);
    win.document.querySelectorAll = ((selector: string) => (lookups++, query(selector))) as typeof win.document.querySelectorAll;

    return { win, observed, lookups: () => lookups, flushFrame: () => frames.splice(0).forEach((f) => f()) };
  }

  it('finds all of them in one pass over the page', () => {
    const page = crowdedPage();
    const tracker = trackRects(page.win, () => undefined);

    sources.forEach((source, i) => tracker.follow(`problem:${i}`, source));
    page.flushFrame();

    expect(page.lookups()).toBe(1);
  });

  it('looks nothing up while an animation changes styles and texts', async () => {
    const page = crowdedPage();
    const tracker = trackRects(page.win, () => undefined);
    sources.forEach((source, i) => tracker.follow(`problem:${i}`, source));
    tracker.follow('problem:gone', 'src/Gone.svelte:1:1');
    page.flushFrame();
    const before = page.lookups();

    for (let i = 0; i < 10; i++) {
      page.win.document.body.setAttribute('data-n', String(i));
      page.win.document.querySelector('p')!.textContent = String(i);
      page.win.document.body.append(page.win.document.createElement('i'));
      await Promise.resolve();
      page.flushFrame();
    }

    expect(page.lookups() - before).toBe(0);
  });

  it('looks again, once, when a followed element appears or gets its source later', async () => {
    const page = crowdedPage();
    const sent: string[] = [];
    const tracker = trackRects(page.win, (slot, rect) => rect && sent.push(slot));
    tracker.follow('late', 'src/Late.svelte:1:1');
    tracker.follow('stamped', 'src/Stamped.svelte:1:1');
    page.flushFrame();
    const before = page.lookups();

    page.win.document.body.insertAdjacentHTML('beforeend', '<div><b data-feega-src="src/Late.svelte:1:1">x</b></div><i>y</i>');
    page.win.document.body.lastElementChild!.setAttribute('data-feega-src', 'src/Stamped.svelte:1:1');
    await Promise.resolve();
    page.flushFrame();

    expect({ sent, lookups: page.lookups() - before }).toEqual({ sent: ['late', 'stamped'], lookups: 1 });
  });

  it('never measures an element that left the page in the same moment', () => {
    const page = crowdedPage();
    const sent: (object | null)[] = [];
    const tracker = trackRects(page.win, (_, rect) => sent.push(rect));
    tracker.follow('problem:0', sources[0]);
    page.flushFrame();

    tracker.follow('problem:0', sources[0]);
    page.win.document.querySelector('p')!.remove();
    page.flushFrame();

    expect(sent.at(-1)).toBeNull();
  });

  it('keeps watching the size of every followed element, also after hot reload', async () => {
    const page = crowdedPage();
    const tracker = trackRects(page.win, () => undefined);
    sources.forEach((source, i) => tracker.follow(`problem:${i}`, source));
    page.flushFrame();
    expect(page.observed.size).toBe(SLOTS + BODY);

    page.win.document.body.innerHTML = sources.map((s) => `<p data-feega-src="${s}">y</p>`).join('');
    await Promise.resolve();
    page.flushFrame();

    expect(page.observed.size).toBe(SLOTS + BODY);
    expect([...page.observed].every((el) => el.isConnected)).toBe(true);
  });

  it('ignores unrelated attribute mutations while reacting to layout attributes', async () => {
    const { win, flushFrame } = pageWithLayout();
    let changes = 0;
    const tracker = trackRects(win, () => undefined, () => changes++);
    tracker.follow('selected', SOURCE);
    flushFrame();
    const before = changes;

    win.document.body.setAttribute('data-n', '1');
    win.document.body.setAttribute('aria-live', 'polite');
    await Promise.resolve();
    expect(changes).toBe(before);

    win.document.body.setAttribute('data-state', 'open');
    await Promise.resolve();
    expect(changes).toBe(before + 1);
  });
});
