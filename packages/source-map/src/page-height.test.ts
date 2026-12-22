import { describe, expect, it } from 'vitest';
import { heightMeter } from './paint-signal.js';

type Box = { top: number; height: number; style?: Record<string, string>; kids?: Box[]; margin?: number };

type Fake = { rect: { top: number; bottom: number; width: number; height: number }; style: Record<string, string>; children: Fake[]; getBoundingClientRect: () => Fake['rect'] };

const DEFAULTS = { position: 'static', display: 'block', overflowY: 'visible', paddingBottom: '0px', borderBottomWidth: '0px', marginBottom: '0px' };

const fake = (box: Box): Fake => {
  const style = { ...DEFAULTS, ...box.style, marginBottom: `${box.margin ?? 0}px` };
  const rect = { top: box.top, bottom: box.top + box.height, width: 100, height: box.height };

  return { rect, style, children: (box.kids ?? []).map(fake), getBoundingClientRect: () => rect };
};

const bottomOf = (el: Fake): number => (el.style.position === 'fixed' ? 0 : Math.max(el.rect.bottom, ...el.children.map(bottomOf)));

const MARGIN = 8;

type Page = (viewport: number) => Box[];

const windowOf = (page: Page, viewport: number) => {
  const win = {
    innerHeight: viewport,
    scrollY: 0,
    document: { documentElement: { scrollHeight: 0 }, body: null as unknown as Fake },
    getComputedStyle: (el: Fake) => el.style,
    resize(height: number) {
      win.innerHeight = height;
      const body = fake({ top: 0, height: Math.max(height, ...page(height).map((box) => box.top + box.height)), style: { minHeight: `${height}px` }, kids: page(height) });
      body.style.marginBottom = '0px';
      win.document.body = body;
      win.document.documentElement.scrollHeight = Math.max(height, bottomOf(body));
    }
  };
  win.resize(viewport);

  return win;
};

const section = (top: number, height: number, extra: Partial<Box> = {}): Box => ({ top, height, ...extra });

const settle = (page: Page, start: number, steps = 6) => {
  const win = windowOf(page, start);
  const measure = heightMeter(win as never);
  const reports = [measure()];
  for (let step = 0; step < steps; step++) {
    win.resize(Math.max(reports.at(-1)!, 1));
    reports.push(measure());
  }

  return reports;
};

const lastOf = (list: number[]) => list.at(-1)!;

describe('the page height follows the content, up and down', () => {
  const CONTENT = 3000;
  const flat: Page = () => [section(0, CONTENT)];

  it('shrinks when the frame was taller than the page', () => {
    const win = windowOf(flat, 12000);

    expect(heightMeter(win as never)()).toBe(CONTENT);
  });

  it('shrinks after a longer page was shown in the same frame', () => {
    let content = 9000;
    const win = windowOf(() => [section(0, content)], 900);
    const measure = heightMeter(win as never);
    expect(measure()).toBe(9000);

    content = 3000;
    win.resize(9000);

    expect(measure()).toBe(3000);
  });

  it('grows when the content grows in a frame that fits it', () => {
    let content = 3000;
    const win = windowOf(() => [section(0, content)], 3000);
    const measure = heightMeter(win as never);
    measure();

    content = 5000;
    win.resize(3000);

    expect(measure()).toBe(5000);
  });

  it('follows an accordion opening and closing', () => {
    let open = false;
    const win = windowOf(() => [section(0, open ? 4000 : 3000)], 3000);
    const measure = heightMeter(win as never);
    const seen = [measure()];
    open = true;
    win.resize(3000);
    seen.push(measure());
    open = false;
    win.resize(4000);
    seen.push(measure());

    expect(seen).toEqual([3000, 4000, 3000]);
  });

  it('follows content that arrives late', () => {
    let images = 0;
    const win = windowOf(() => [section(0, 1000), section(1000, 600 + images)], 1600);
    const measure = heightMeter(win as never);
    const seen = [measure()];
    images = 1400;
    win.resize(1600);
    seen.push(measure());

    expect(seen).toEqual([1600, 3000]);
  });

  it('settles in one step on a page with a viewport-tall hero', () => {
    const hero: Page = (viewport) => [section(0, viewport, { kids: [section(0, 200)] }), section(viewport, 2000)];

    const reports = settle(hero, 900);

    expect(new Set(reports.slice(2)).size).toBe(1);
  });

  it('reports the content of a short page whose body is min-height 100vh', () => {
    const short: Page = (viewport) => [{ top: 0, height: viewport, style: { minHeight: `${viewport}px` }, kids: [section(0, 500)] }];

    expect(heightMeter(windowOf(short, 7000) as never)()).toBe(500);
    expect(heightMeter(windowOf(short, 900) as never)()).toBe(500);
  });

  it('settles a short page with a 100vh wrapper and does not oscillate', () => {
    const short: Page = (viewport) => [{ top: 0, height: viewport, kids: [section(0, 300), section(300, 400)] }];

    const reports = settle(short, 5000);

    expect(new Set(reports.slice(1))).toEqual(new Set([700]));
  });

  it('keeps a fixed bar out of the height', () => {
    const barred: Page = (viewport) => [section(0, CONTENT), { top: viewport - 60, height: 60, style: { position: 'fixed' } }];

    expect(heightMeter(windowOf(barred, 12000) as never)()).toBe(CONTENT);
  });

  it('stops at an element that clips its overflow', () => {
    const clipped: Page = () => [section(0, 800, { style: { overflowY: 'hidden' }, kids: [section(0, 5000)] }), section(800, 700)];

    expect(heightMeter(windowOf(clipped, 9000) as never)()).toBe(1500);
  });

  it('stops at an inner scroller', () => {
    const scrolled: Page = () => [section(0, 600, { style: { overflowY: 'auto' }, kids: [section(0, 4000)] })];

    expect(heightMeter(windowOf(scrolled, 8000) as never)()).toBe(600);
  });

  it('counts the bottom margin of the last block', () => {
    const margined: Page = () => [section(0, 1000, { margin: MARGIN })];

    expect(heightMeter(windowOf(margined, 4000) as never)()).toBe(1000 + MARGIN);
  });

  it.each([390, 768, 1440])('measures the same page at a %ipx wide frame start', (width) => {
    const win = windowOf(() => [section(0, 2400)], 6000);
    (win as unknown as { innerWidth: number }).innerWidth = width;

    expect(lastOf([heightMeter(win as never)()])).toBe(2400);
  });
});
