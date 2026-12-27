import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { mountUrlFor } from './mount-hosts.js';
import { reviveProps, rendersNothing, startMount } from './mount-runtime.js';

type Posted = Record<string, unknown>;

function setup(options: { exports?: Record<string, unknown>; draw?: (el: Element, tree: unknown) => void; url?: string } = {}) {
  const win = new JSDOM('<!doctype html><body><div id="root"></div></body>', { pretendToBeVisual: true, url: options.url ?? 'http://localhost/' }).window;
  const posted: Posted[] = [];
  Object.defineProperty(win, 'parent', { value: { postMessage: (data: Posted) => posted.push(data) } });
  const rendered: unknown[] = [];
  const react = { createElement: (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children }), Component: class {}, Fragment: Symbol('fragment') };
  const createRoot = (el: Element) => ({ render: (tree: unknown) => (rendered.push(tree), options.draw?.(el, tree)) });
  const fetched = { json: async () => ({ controls: [{ name: 'size' }] }) };
  const win2 = Object.assign(win, { fetch: async () => fetched });
  const start = (more: Record<string, unknown> = {}) => startMount({ react, createRoot, mod: options.exports ?? { Card: () => null }, name: 'Card', file: 'src/Card.tsx', props: { size: 'sm' }, providers: null, controlsUrl: '/props', win: win2 as unknown as Window, ...more });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return { win: win2, posted, rendered, start, wait };
}

describe('reviveProps', () => {
  it('turns the function marks back into no-ops', () => {
    const props = reviveProps({ onClick: { $fn: true }, size: 'sm' });

    expect(props.size).toBe('sm');
    expect((props.onClick as () => unknown)()).toBeUndefined();
  });

  it('leaves out a prop that was JSX on the page, which cannot be sent', () => {
    expect(reviveProps({ icon: { $jsx: true }, size: 'sm' })).toEqual({ icon: undefined, size: 'sm' });
  });

  it('turns the text mark back into its text, which stands in for children', () => {
    expect(reviveProps({ children: { $text: 'Text' } }).children).toBe('Text');
  });

  it('turns the date marks back into dates', () => {
    const props = reviveProps({ when: { $date: '2026-01-02T00:00:00.000Z' } });

    expect(props.when).toEqual(new Date('2026-01-02T00:00:00.000Z'));
  });
});

describe('rendersNothing', () => {
  it('is true for an empty container and false once anything is in it', () => {
    const doc = new JSDOM('<div id="a"></div><div id="b"><i></i></div><div id="c">text</div>').window.document;

    expect(rendersNothing(doc.getElementById('a')!)).toBe(true);
    expect(rendersNothing(doc.getElementById('b')!)).toBe(false);
    expect(rendersNothing(doc.getElementById('c')!)).toBe(false);
  });
});

describe('startMount', () => {
  it('draws props too long for a request header without sending them to the server', () => {
    const NODE_HEADER_LIMIT = 16_384;
    const text = 'word '.repeat(NODE_HEADER_LIMIT);
    const url = new URL(mountUrlFor({} as Window, { file: 'src/Card.tsx', name: 'Card', props: { text }, source: 'src/Card.tsx:1:1', index: 0 }), 'http://localhost');
    const Card = () => null;
    const { start, rendered } = setup({ url: url.href, exports: { Card } });
    start({ props: { text: 'sample', size: 'sm' } });

    expect(url.pathname.length + url.search.length).toBeLessThan(NODE_HEADER_LIMIT / 2);
    expect(JSON.stringify(rendered)).toContain(text);
    expect(JSON.stringify(rendered)).toContain('"size":"sm"');
  });

  it('fails at once when the file does not export the component', () => {
    const { start, posted } = setup({ exports: { Other: () => null } });
    start();

    expect(posted).toEqual([{ type: 'feega:mount:status', status: 'failed', reason: 'The component is not exported' }]);
  });

  it('takes the default export when the name is not exported', () => {
    const { start, rendered } = setup({ exports: { default: () => null } });
    start();

    expect(rendered).toHaveLength(1);
  });

  it('fails when it rendered nothing', async () => {
    const { start, posted, wait } = setup();
    start({ giveUpMs: 0 });
    await wait(450);

    expect(posted).toContainEqual({ type: 'feega:mount:status', status: 'failed', reason: 'It rendered nothing' });
  });

  it('waits for a component that renders late, as an Astro one does on a cold server', async () => {
    let element: Element | null = null;
    const { start, posted, wait } = setup({ draw: (el) => (element = el) });
    start();
    setTimeout(() => ((element as Element).innerHTML = '<b>late</b>'), 500);
    await wait(1200);

    expect(posted.map((message) => message.status)).toEqual(['ready']);
  });

  it('reports ready with the controls and props once something is on screen', async () => {
    const { start, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<b>hi</b>') });
    start();
    await wait(450);

    expect(posted).toContainEqual({ type: 'feega:mount:status', status: 'ready', name: 'Card', file: 'src/Card.tsx', controls: [{ name: 'size' }], props: { size: 'sm' }, size: { width: 0, height: 0 }, natural: { width: 0, height: 0 } });
  });

  it('reports how big the component came out, so a frame can be cut to it', async () => {
    const { start, win, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<b>hi</b>') });
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ width: 200.4, height: 89.2 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', size: { width: 201, height: 90 } }));
  });

  it('adds the fit padding to the size it reports when the canvas asks to fit', async () => {
    const { start, win, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<b>hi</b>'), url: 'http://localhost/m?fit=1' });
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ width: 200, height: 90 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ size: { width: 232, height: 122 } }));
  });

  it('tightens the padding around the component when the canvas asks to fit it', () => {
    const { start, win } = setup({ url: 'http://localhost/m?fit=1' });
    start();

    expect(win.document.getElementById('feega-focus-canvas')!.textContent).toContain('padding:16px');
  });

  it('keeps the focus padding otherwise', () => {
    const { start, win } = setup();
    start();

    expect(win.document.getElementById('feega-focus-canvas')!.textContent).not.toContain('padding:16px');
  });

  it('un componente a livello di blocco riempie la larghezza del viewport', async () => {
    const { start, win, wait } = setup({ draw: (el) => (el.innerHTML = '<header>menu</header>') });
    start();
    await wait(50);

    expect(win.document.getElementById('root')!.hasAttribute('data-feega-fill')).toBe(true);
    expect(win.document.getElementById('feega-focus-canvas')!.textContent).toContain('[data-feega-fill]{flex:1 1 100%');
  });

  it('un componente inline resta della sua misura', async () => {
    const { start, win, wait } = setup({ draw: (el) => (el.innerHTML = '<span>ok</span>') });
    start();
    await wait(50);

    expect(win.document.getElementById('root')!.hasAttribute('data-feega-fill')).toBe(false);
  });

  it('ignores a page error once the component is on screen', async () => {
    const { start, win, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<b>hi</b>') });
    start();
    win.dispatchEvent(new (win as unknown as { ErrorEvent: typeof ErrorEvent }).ErrorEvent('error', { message: 'Script error.' }));
    await wait(450);

    expect(posted.map((message) => message.status)).toEqual(['ready']);
  });

  it('ignores the ResizeObserver loop notice even before anything is drawn', async () => {
    const { start, win, posted, wait } = setup({ draw: (el) => setTimeout(() => (el.innerHTML = '<b>late</b>'), 100) });
    start();
    win.dispatchEvent(new (win as unknown as { ErrorEvent: typeof ErrorEvent }).ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' }));
    await wait(600);

    expect(posted.map((message) => message.status)).toEqual(['ready']);
  });

  it('still fails on a real error before anything is drawn', () => {
    const { start, win, posted } = setup();
    start();
    win.dispatchEvent(new (win as unknown as { ErrorEvent: typeof ErrorEvent }).ErrorEvent('error', { message: 'Cannot read properties of undefined' }));

    expect(posted).toContainEqual({ type: 'feega:mount:status', status: 'failed', reason: 'Cannot read properties of undefined' });
  });

  it('tells the page which props the component declares once it fails, so they can be filled in', async () => {
    const { start, win, posted, wait } = setup();
    start();
    win.dispatchEvent(new (win as unknown as { ErrorEvent: typeof ErrorEvent }).ErrorEvent('error', { message: 'Cannot read properties of undefined' }));
    await wait(30);

    expect(posted).toContainEqual({ type: 'feega:mount:controls', controls: [{ name: 'size' }] });
  });

  it('does not ask for the props of a component that rendered', async () => {
    const { start, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<b>hi</b>') });
    start();
    await wait(450);

    expect(posted.map((message) => message.type)).toEqual(['feega:mount:status']);
  });

  it('draws again with the props and the variants it is sent', () => {
    const { start, win, rendered } = setup();
    start();
    win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data: { type: 'feega:mount:props', props: { size: 'lg' }, variants: [{ label: 'a', props: { size: 'sm' } }, { label: 'b', props: {} }] } }));

    expect(rendered).toHaveLength(2);
    expect(JSON.stringify(rendered[1])).toContain('"data-feega-variant":"b"');
    expect(JSON.stringify(rendered[1])).toContain('"size":"sm"');
  });
});

describe('a row of variants asked for in the address', () => {
  const VARIANTS = encodeURIComponent(JSON.stringify([{ name: 'Primary', props: { tone: 'primary' } }, { name: 'Ghost', props: { tone: 'ghost' } }]));
  const url = (more = '') => `http://localhost/m?variants=${VARIANTS}&row=1${more}`;

  it('draws one instance for each variant with its own props over the shared ones', () => {
    const { start, rendered } = setup({ url: url() });
    start();
    const text = JSON.stringify(rendered[0]);

    expect(text).toContain('"tone":"primary"');
    expect(text).toContain('"tone":"ghost"');
    expect(text).toContain('"size":"sm"');
  });

  it('puts the name of each variant under it', () => {
    const { start, rendered } = setup({ url: url() });
    start();
    const text = JSON.stringify(rendered[0]);

    expect(text).toContain('"children":["Primary"]');
    expect(text).toContain('"children":["Ghost"]');
  });

  it('sets the width of each variant when the address asks for one', () => {
    const { start, rendered } = setup({ url: url('&width=320') });
    start();

    expect(JSON.stringify(rendered[0])).toContain('"width":320');
  });

  it('keeps the plain page when the address has no variants', () => {
    const { start, rendered } = setup();
    start();

    expect(JSON.stringify(rendered[0])).not.toContain('data-feega-variant');
  });

  it('says which revision of the variants it shows, so the editor can tell a stale page', async () => {
    const { start, win, posted, wait } = setup({ url: url('&rev=abc'), draw: (el) => (el.innerHTML = '<b>hi</b>') });
    start();
    await wait(450);
    win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data: { type: 'feega:mount:props', variants: [{ label: 'A', props: {} }], row: { width: 0, rev: 'def' } } }));
    await wait(450);

    expect(posted.filter((message) => message.status === 'ready').map((message) => message.rev)).toEqual(['abc', 'def']);
  });

  it('reports where each variant is, so the editor can tell which one was clicked', async () => {
    const { start, win, posted, wait } = setup({
      url: url(),
      draw: (el) => {
        el.innerHTML = '<div data-feega-variant="Primary" data-feega-index="0"></div><div data-feega-variant="Ghost" data-feega-index="1"></div>';
        [...el.children].forEach((cell, at) => (cell.getBoundingClientRect = () => ({ left: at * 100, top: 0, width: 90, height: 40 }) as DOMRect));
      }
    });
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 190, height: 40 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', rev: '', cells: [{ index: 0, label: 'Primary', x: 0, y: 0, width: 90, height: 40 }, { index: 1, label: 'Ghost', x: 100, y: 0, width: 90, height: 40 }] }));
  });

  it('reports each variant where it sits in the page, not where it sits in the root', async () => {
    const { start, win, posted, wait } = setup({
      url: url(),
      draw: (el) => {
        el.innerHTML = '<div data-feega-variant="Primary" data-feega-index="0"><span></span><i></i></div>';
        const cell = el.children[0] as HTMLElement;
        cell.getBoundingClientRect = () => ({ left: 56, top: 70, width: 90, height: 60 }) as DOMRect;
        (cell.children[0] as HTMLElement).getBoundingClientRect = () => ({ left: 56, top: 70, width: 90, height: 40 }) as DOMRect;
      }
    });
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 40, top: 50, width: 120, height: 80 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', cells: [{ index: 0, label: 'Primary', x: 56, y: 70, width: 90, height: 40 }], size: { width: 106, height: 80 } }));
  });

  it('reports the variants again when the frame is resized, because the page recentres them', async () => {
    const { start, win, posted, wait } = setup({ url: url(), draw: (el) => (el.innerHTML = '<div data-feega-variant="Primary" data-feega-index="0"></div>') });
    start();
    await wait(450);
    const before = posted.filter((message) => message.status === 'ready').length;
    win.dispatchEvent(new (win as unknown as { Event: typeof Event }).Event('resize'));
    await wait(450);

    expect(posted.filter((message) => message.status === 'ready').length).toBe(before + 1);
  });

  it('reports the row again when a variant grows after it was drawn, so its name stays inside the item', async () => {
    const { start, win, posted, wait } = setup({ url: url(), draw: (el) => (el.innerHTML = '<div data-feega-variant="Primary" data-feega-index="0"></div>') });
    const watchers: Array<() => void> = [];
    Object.assign(win, { ResizeObserver: class { constructor(notify: () => void) { watchers.push(notify); } observe() {} } });
    start();
    await wait(450);
    const before = posted.filter((message) => message.status === 'ready').length;
    watchers.forEach((notify) => notify());
    await wait(450);

    expect(posted.filter((message) => message.status === 'ready').length).toBe(before + 1);
  });

  it('reports the background of the page so the editor can draw the component on it', async () => {
    const { start, win, posted, wait } = setup({ url: url(), draw: (el) => (el.innerHTML = '<b></b>') });
    win.document.body.style.backgroundColor = 'rgb(11, 11, 16)';
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', backdrop: 'rgb(11, 11, 16)' }));
  });

  it('measures the whole row even when the page is narrower than the variants', async () => {
    const { start, win, posted, wait } = setup({
      url: url(),
      draw: (el) => {
        el.innerHTML = '<div data-feega-variant="Primary" data-feega-index="0"></div><div data-feega-variant="Ghost" data-feega-index="1"></div>';
        [...el.children].forEach((cell, at) => (cell.getBoundingClientRect = () => ({ left: at * 100, top: 0, width: 90, height: 40 }) as DOMRect));
      }
    });
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 120, height: 40 }) as DOMRect;
    start();
    await wait(450);

    expect(posted).toContainEqual(expect.objectContaining({ status: 'ready', size: { width: 190, height: 40 } }));
  });

  it('draws the row again when the editor sends new variants, without a reload', () => {
    const { start, win, rendered } = setup({ url: url() });
    start();
    win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data: { type: 'feega:mount:props', props: { size: 'sm' }, variants: [{ label: 'Solo', props: { tone: 'x' } }], row: { width: 280 } } }));
    const text = JSON.stringify(rendered[1]);

    expect(text).toContain('"children":["Solo"]');
    expect(text).toContain('"width":280');
    expect(text).not.toContain('Ghost');
  });

  it('reports the new size once a live redraw has settled, so the item can follow it', async () => {
    const { start, win, posted, wait } = setup({ url: url(), draw: (el) => (el.innerHTML = '<b>hi</b>') });
    let width = 100;
    win.document.getElementById('root')!.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: 40 }) as DOMRect;
    start();
    await wait(450);
    width = 260;
    win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data: { type: 'feega:mount:props', variants: [{ label: 'A', props: {} }], row: { width: 0 } } }));
    await wait(450);

    expect(posted.filter((message) => message.status === 'ready').map((message) => (message.size as { width: number }).width)).toEqual([100, 260]);
  });
});

describe('measuring a frame on request', () => {
  it('answers a measure request with the facts of what is on screen', async () => {
    const { start, win, posted, wait } = setup({ draw: (el) => (el.innerHTML = '<div style="width:1080px"><p style="font-size:12px">tiny</p></div>') });
    start();
    await wait(450);
    win.dispatchEvent(new (win as unknown as { MessageEvent: typeof MessageEvent }).MessageEvent('message', { data: { type: 'feega:mount:measure', width: 1080, height: 1350 } }));

    expect(posted).toContainEqual({ type: 'feega:mount:facts', facts: [{ kind: 'small-text', text: 'tiny', fontPx: 12, minPx: 24 }] });
  });
});

