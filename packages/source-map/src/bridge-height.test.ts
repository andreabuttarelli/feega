import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { installBridge } from './bridge.js';
import { PAGE_HEIGHT } from './paint-signal.js';

function heightPage(initialHeight: number) {
  const dom = new JSDOM('<!doctype html><html><body><main>Hi</main></body></html>', { url: 'http://localhost:3000/home' });
  const win = dom.window;
  let height = initialHeight;
  const observed = new Set<Element>();
  let disconnected = false;
  let notifyResize: (() => void) | null = null;
  let intervals = 0;

  Object.defineProperty(win.document.documentElement, 'scrollHeight', { get: () => height, configurable: true });
  Object.defineProperty(win, 'innerHeight', { get: () => 800, configurable: true });
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    const h = this.tagName === 'BODY' || this.tagName === 'MAIN' ? height : 0;
    return { x: 0, y: 0, width: 100, height: h, top: 0, left: 0, right: 100, bottom: h, toJSON() {} } as DOMRect;
  };
  Object.assign(win, {
    setInterval: () => ++intervals,
    ResizeObserver: class {
      constructor(run: () => void) {
        notifyResize = run;
      }
      observe(el: Element) {
        observed.add(el);
      }
      disconnect() {
        disconnected = true;
        observed.clear();
      }
    }
  });

  const listened: string[] = [];
  const listen = win.addEventListener.bind(win);
  Object.assign(win, { addEventListener: (type: string, ...rest: [EventListener, boolean?]) => (listened.push(type), listen(type, ...rest)) });

  const sent: Record<string, unknown>[] = [];
  installBridge(win as unknown as Window, { emit: (message: Record<string, unknown>) => sent.push(message) });

  return {
    win,
    sent,
    listened,
    observed,
    intervals: () => intervals,
    disconnected: () => disconnected,
    setHeight: (next: number) => void (height = next),
    fireResize: () => notifyResize?.()
  };
}

describe('bridge page height reporting', () => {
  it('reports a resize at once, checks for a while after opening, and stops on unload', () => {
    const page = heightPage(1200);

    expect(page.intervals()).toBe(1);
    expect(page.observed.has(page.win.document.documentElement)).toBe(true);
    expect(page.observed.has(page.win.document.body)).toBe(true);

    page.fireResize();
    page.fireResize();
    page.setHeight(1800);
    page.fireResize();
    page.setHeight(2100);
    page.win.dispatchEvent(new page.win.Event('load'));

    const heights = page.sent.filter((m) => m.type === PAGE_HEIGHT).map((m) => m.documentHeight);
    expect(heights).toEqual([1200, 1800, 2100]);

    page.win.dispatchEvent(new page.win.Event('pagehide'));
    expect(page.disconnected()).toBe(true);
  });

  it('adds no unload listener to the app, which Chrome refuses and which blocks the back cache', () => {
    expect(heightPage(1200).listened).not.toContain('unload');
  });
});
