import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { startMount } from './mount-runtime.js';

type Posted = Record<string, unknown>;

const VARIANTS = encodeURIComponent(JSON.stringify([{ name: 'A', props: {} }]));
const addressWith = (more = '') => `http://localhost/m?variants=${VARIANTS}&row=1${more}`;

function setup(url: string, draw?: (el: Element) => void) {
  const win = new JSDOM('<!doctype html><body><div id="root"></div></body>', { pretendToBeVisual: true, url }).window;
  const posted: Posted[] = [];
  Object.defineProperty(win, 'parent', { value: { postMessage: (data: Posted) => posted.push(data) } });
  const react = { createElement: (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children }), Component: class {}, Fragment: Symbol('fragment') };
  const createRoot = (el: Element) => ({ render: () => draw?.(el) });
  const fetched = { json: async () => ({ controls: [] }) };
  const live = Object.assign(win, { fetch: async () => fetched });
  const start = () => startMount({ react, createRoot, mod: { Card: () => null }, name: 'Card', file: 'src/Card.tsx', props: {}, providers: null, controlsUrl: '/props', win: live as unknown as Window });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const tell = (data: unknown) => win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data }));
  const rules = () => win.document.getElementById('feega-area')?.textContent ?? '';

  return { win, posted, start, wait, tell, rules };
}

const row = (fixed: { w: boolean; h: boolean }, rev = 'x') => ({ type: 'feega:mount:props', variants: [{ label: 'A', props: {} }], row: { width: 0, rev, fixed } });

describe('the area of a component on a board', () => {
  it('lays out a plain row when no side is fixed', () => {
    const { start, rules } = setup(addressWith());
    start();

    expect(rules()).toBe('');
  });

  it('lays out the fixed sides from the address, before the first picture', () => {
    const { start, rules } = setup(addressWith('&fixw=1'));
    start();

    expect(rules()).toContain('overflow-x:clip');
  });

  it('lays out again when the editor says a side became fixed or hugs again', async () => {
    const { start, wait, tell, rules } = setup(addressWith(), (el) => (el.innerHTML = '<b>hi</b>'));
    start();
    await wait(450);

    tell(row({ w: true, h: true }));
    expect(rules()).toContain('height:100vh');

    tell(row({ w: false, h: false }, 'y'));
    expect(rules()).toBe('');
  });

  it('drops the canvas padding from the size it reports once a side is fixed', async () => {
    const { win, start, posted, wait } = setup(addressWith('&fit=1&fixh=1'), (el) => (el.innerHTML = '<b>hi</b>'));
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 50 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', size: { width: 100, height: 50 } }));
  });

  it('tells how far the component reaches and the size of its container, in probe mode', async () => {
    const { win, start, posted, wait } = setup(addressWith('&probe=1&fixw=1&fixh=1'), (el) => {
      el.innerHTML = '<div data-feega-variant="A" data-feega-index="0"><section></section></div>';
      const cell = el.firstElementChild!;
      const whole = { left: 0, top: 0, right: 960, bottom: 640, width: 960, height: 640 } as DOMRect;
      cell.getBoundingClientRect = () => whole;
      cell.firstElementChild!.getBoundingClientRect = () => whole;
    });
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', extent: { width: 960, height: 640 }, viewport: { width: win.innerWidth, height: win.innerHeight } }));
  });

  it('reports what the component measures when nothing is fixed, net of the canvas padding', async () => {
    const { win, start, posted, wait } = setup(addressWith('&fit=1'), (el) => (el.innerHTML = '<b>hi</b>'));
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 50 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', size: { width: 132, height: 82 }, natural: { width: 100, height: 50 } }));
  });
});
