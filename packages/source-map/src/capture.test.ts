import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { installBridge } from './bridge.js';
import { MEDIA_WAIT_MS, captureFull, captureTab } from './capture.js';

const PNG = 'iVBORw0KGgo=';
const URL_PNG = `data:image/png;base64,${PNG}`;
const CARD = 'src/Card.tsx:4:5';

const page = () => new JSDOM(`<!doctype html><body style="background: rgb(10, 10, 10)"><main><article data-feega-src="${CARD}"><h2>One</h2></article><article data-feega-src="${CARD}"><h2>Two</h2></article></main></body>`, { pretendToBeVisual: true, url: 'http://localhost/' }).window as unknown as Window;

type Drawn = { node: Element; options: Record<string, unknown> };

const renderer = () => {
  const drawn: Drawn[] = [];
  return { drawn, render: async (node: Element, options: Record<string, unknown>) => (drawn.push({ node, options }), URL_PNG) };
};

describe('capturing the tab', () => {
  it('draws the whole page at the size of the window, from where it is scrolled', async () => {
    const win = page();
    Object.defineProperty(win, 'innerWidth', { value: 390 });
    Object.defineProperty(win, 'innerHeight', { value: 844 });
    Object.defineProperty(win, 'scrollY', { value: 120 });
    const { drawn, render } = renderer();

    const png = await captureTab(win, {}, render);

    expect(png).toBe(PNG);
    expect(drawn[0].node).toBe(win.document.documentElement);
    expect(drawn[0].options).toMatchObject({ width: 390, height: 844, style: { transform: 'translate(0px, -120px)' } });
  });

  it('keeps a scrolled list where the person left it', async () => {
    const { drawn, render } = renderer();

    await captureTab(page(), {}, render);

    expect(drawn[0].options.features).toMatchObject({ restoreScrollPosition: true });
  });

  it('does not shift a scrolled page twice', async () => {
    const win = page();
    Object.defineProperty(win, 'scrollY', { value: 120 });
    const { drawn, render } = renderer();

    await captureTab(win, {}, render);

    expect(drawn[0].options.features).toMatchObject({ restoreScrollPosition: false });
  });

  it('rebuilds the layout before drawing the tab too', async () => {
    const win = page();
    const writes: string[] = [];
    Object.defineProperty(win.document.documentElement.style, 'display', { get: () => '', set: (value: string) => writes.push(value) });

    await captureTab(win, {}, async () => (writes.push('draw'), URL_PNG));

    expect(writes).toEqual(['none', '', 'draw']);
  });

  it('paints behind a transparent page with white and keeps the colour of a painted one', async () => {
    const painted = renderer();
    await captureTab(page(), {}, painted.render);
    const bare = renderer();
    const win = page();
    win.document.body.removeAttribute('style');
    await captureTab(win, {}, bare.render);

    expect(painted.drawn[0].options.backgroundColor).toBe('rgb(10, 10, 10)');
    expect(bare.drawn[0].options.backgroundColor).toBe('#ffffff');
  });

  it('loads the lazy images for the picture, waits little for each, and leaves the page as it was', async () => {
    const win = page();
    const image = win.document.createElement('img');
    image.setAttribute('loading', 'lazy');
    win.document.body.append(image);
    const during: unknown[] = [];

    await captureTab(win, {}, async (_: Element, options: Record<string, unknown>) => (during.push(image.getAttribute('loading'), options.timeout), URL_PNG));

    expect(during).toEqual(['eager', MEDIA_WAIT_MS]);
    expect(image.getAttribute('loading')).toBe('lazy');
  });

  it('draws only the selected element, without its own margin shifting it out of the picture', async () => {
    const win = page();
    const { drawn, render } = renderer();

    await captureTab(win, { selector: `[data-feega-src="${CARD}"]`, index: 1 }, render);

    expect(drawn[0].node.textContent).toBe('Two');
    expect(drawn[0].options).toMatchObject({ style: { margin: '0' } });
  });

  const sizedCard = (win: Window, width: number, height: number) => {
    const card = win.document.querySelector(`[data-feega-src="${CARD}"]`)!;
    card.getBoundingClientRect = () => ({ width, height }) as DOMRect;
  };

  it('draws a small element at the scale that fills the target, so it stays sharp when enlarged', async () => {
    const win = page();
    sizedCard(win, 100, 50);
    const { drawn, render } = renderer();

    await captureTab(win, { selector: `[data-feega-src="${CARD}"]`, fit: { width: 400, height: 300 } }, render);

    expect(drawn[0].options).toMatchObject({ style: { margin: '0' }, scale: 4 });
  });

  it('is limited by the tighter axis and rounds up', async () => {
    const win = page();
    sizedCard(win, 100, 200);
    const { drawn, render } = renderer();

    await captureTab(win, { selector: `[data-feega-src="${CARD}"]`, fit: { width: 400, height: 300 } }, render);

    expect(drawn[0].options).toMatchObject({ scale: 2 });
  });

  it('never goes below the natural size nor above the cap', async () => {
    const big = page();
    sizedCard(big, 2000, 1000);
    const tiny = page();
    sizedCard(tiny, 4, 4);
    const drawnBig = renderer();
    const drawnTiny = renderer();

    await captureTab(big, { selector: `[data-feega-src="${CARD}"]`, fit: { width: 400, height: 300 } }, drawnBig.render);
    await captureTab(tiny, { selector: `[data-feega-src="${CARD}"]`, fit: { width: 400, height: 300 } }, drawnTiny.render);

    expect(drawnBig.drawn[0].options).toMatchObject({ scale: 1 });
    expect(drawnTiny.drawn[0].options).toMatchObject({ scale: 4 });
  });

  it('never draws an element that is hidden', async () => {
    const win = page();
    const { render } = renderer();
    win.document.querySelectorAll<HTMLElement>(`[data-feega-src="${CARD}"]`).forEach((card) => (card.style.display = 'none'));

    await expect(captureTab(win, { selector: `[data-feega-src="${CARD}"]` }, render)).rejects.toThrow('hidden');
  });

  it('never draws an element with more inside than the asked limit', async () => {
    const win = page();
    const { render } = renderer();
    const ask = { selector: `[data-feega-src="${CARD}"]` };

    await expect(captureTab(win, { ...ask, limit: 0 }, render)).rejects.toThrow('large');
    await expect(captureTab(win, { ...ask, limit: 1 }, render)).resolves.toBe(PNG);
  });

  it('draws the whole page when the selection is not on it', async () => {
    const win = page();
    const { drawn, render } = renderer();

    await captureTab(win, { selector: '[data-feega-src="gone"]' }, render);

    expect(drawn[0].node).toBe(win.document.documentElement);
  });
});

describe('capturing the whole document', () => {
  const tall = (height: number) => {
    const win = page();
    Object.defineProperty(win, 'innerWidth', { value: 1440 });
    Object.defineProperty(win, 'innerHeight', { value: 900 });
    Object.defineProperty(win.document.documentElement, 'scrollHeight', { value: height });
    Object.defineProperty(win.document.documentElement, 'clientWidth', { value: 1440, configurable: true });
    return win;
  };

  it('draws from the top at the document height and the asked scale', async () => {
    const win = tall(4200);
    Object.defineProperty(win, 'scrollY', { value: 300 });
    const { drawn, render } = renderer();

    const shot = await captureFull(win, { full: true, scale: 0.5, maxHeight: 15000 }, render);

    expect(shot).toEqual({ png: PNG, height: 4200, capped: false, anchors: [], hits: 0, geometry: { width: 1440, height: 900, dpr: 1, scrollY: 300, scheme: 'light' } });
    expect(drawn[0].node).toBe(win.document.documentElement);
    expect(drawn[0].options).toMatchObject({ width: 1440, height: 4200, scale: 0.5 });
    expect(drawn[0].options.style).toEqual({ width: '1440px' });
  });

  const loading = (win: Window, entries: Record<string, { responseEnd?: number; responseStatus?: number }[]>) => Object.defineProperty(win.performance, 'getEntriesByType', { value: (type: string) => entries[type] ?? [], configurable: true });

  it('never takes a picture of a page that answered with a server error', async () => {
    const win = tall(844);
    loading(win, { navigation: [{ responseStatus: 500 }] });
    const { drawn, render } = renderer();

    await expect(captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, render)).rejects.toThrow('500');
    expect(drawn).toEqual([]);
  });

  it('still draws an error page when that state is what was asked for', async () => {
    const win = tall(844);
    loading(win, { navigation: [{ responseStatus: 500 }] });
    const { drawn, render } = renderer();

    await captureFull(win, { full: true, scale: 1, maxHeight: 15000, state: true }, render);

    expect(drawn).toHaveLength(1);
  });

  it('waits for a page that is still loading its files', async () => {
    const win = tall(844);
    const files = [{ responseEnd: win.performance.now() }];
    loading(win, { resource: files });
    const { drawn, render } = renderer();
    const late = setTimeout(() => files.push({ responseEnd: win.performance.now() }), 500);

    const shot = captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, render);
    await new Promise((done) => setTimeout(done, 900));
    expect(drawn).toEqual([]);

    await shot;
    clearTimeout(late);
    expect(drawn).toHaveLength(1);
  });

  it('reads the page without drawing it when only the numbers are wanted', async () => {
    const win = tall(4200);
    const { drawn, render } = renderer();

    const shot = await captureFull(win, { full: true, bare: true, scale: 0.5, maxHeight: 15000 }, render);

    expect(drawn).toEqual([]);
    expect(shot).toMatchObject({ png: '', height: 4200, capped: false });
  });

  it('lays the page out at the width left by the scrollbar, so centred sections stay centred', async () => {
    const win = tall(4200);
    Object.defineProperty(win.document.documentElement, 'clientWidth', { value: 1425, configurable: true });
    const { drawn, render } = renderer();

    await captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, render);

    expect(drawn[0].options).toMatchObject({ width: 1440, style: { width: '1425px' } });
  });

  it('rebuilds the layout before drawing, so a stale auto margin is not frozen into the picture', async () => {
    const win = tall(4200);
    const writes: string[] = [];
    const style = win.document.documentElement.style;
    Object.defineProperty(style, 'display', { get: () => '', set: (value: string) => writes.push(value) });
    const { render } = renderer();

    await captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, async (...args) => (writes.push('draw'), render(...args)));

    expect(writes).toEqual(['none', '', 'draw']);
  });

  it('lets a lazy video load while it is drawn, so the renderer never waits on it forever', async () => {
    const win = tall(4200);
    win.document.body.insertAdjacentHTML('beforeend', '<video preload="none" src="/clip.webm"></video>');
    const video = win.document.querySelector('video')!;
    const during: string[] = [];

    await captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, async () => (during.push(video.preload), URL_PNG));

    expect(during).toEqual(['auto']);
    expect(video.preload).toBe('none');
  });

  it('cuts a page taller than the cap and says so', async () => {
    const { drawn, render } = renderer();

    const shot = await captureFull(tall(40000), { full: true, scale: 0.4, maxHeight: 15000 }, render);

    expect(shot).toMatchObject({ height: 15000, capped: true });
    expect(drawn[0].options).toMatchObject({ height: 15000 });
  });

  it('waits for the fonts before it measures', async () => {
    const win = tall(1000);
    const order: string[] = [];
    Object.defineProperty(win.document, 'fonts', { value: { ready: new Promise<void>((resolve) => setTimeout(() => (order.push('fonts'), resolve()), 5)) } });

    await captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, async () => (order.push('draw'), URL_PNG));

    expect(order).toEqual(['fonts', 'draw']);
  });
});

describe('the link anchors of a capture', () => {
  const NAV = 'src/Nav.svelte';
  const withLinks = () => {
    const win = new JSDOM(`<!doctype html><body><nav data-feega-src="${NAV}:1:1"><a data-feega-src="${NAV}:2:3" href="/a">  Pricing
 plans </a><a data-feega-src="other.svelte:5:1" href="/b">B</a><p data-feega-src="${NAV}:3:3">text</p></nav></body>`, { pretendToBeVisual: true, url: 'http://localhost/' }).window as unknown as Window;
    Object.defineProperty(win, 'innerWidth', { value: 1440 });
    Object.defineProperty(win, 'scrollX', { value: 0 });
    Object.defineProperty(win, 'scrollY', { value: 50 });
    Object.defineProperty(win.document.documentElement, 'scrollHeight', { value: 2000 });
    win.document.querySelectorAll('a, p').forEach((el) => {
      (el as Element).getBoundingClientRect = () => ({ left: 10, top: 20, width: 80, height: 24 }) as DOMRect;
    });
    return win;
  };

  it('reports the box of each link element in the asked files, from the top of the page', async () => {
    const shot = await captureFull(withLinks(), { full: true, scale: 1, maxHeight: 15000, sources: [NAV] }, renderer().render);

    expect(shot.anchors).toEqual([{ src: `${NAV}:2:3`, tag: 'a', x: 10, y: 70, w: 80, h: 24, href: '/a', text: 'Pricing plans' }]);
  });

  it('reports a link to a wanted path from any file, with the path it goes to', async () => {
    const win = new JSDOM(`<!doctype html><body><a data-feega-src="src/Crumb.svelte:9:3" href="https://site.test/it/wiki/?x=1">W</a><a data-feega-src="src/Crumb.svelte:10:3" href="https://elsewhere.test/wiki">X</a><a data-feega-src="src/Crumb.svelte:11:3" href="/other">O</a></body>`, { pretendToBeVisual: true, url: 'https://site.test/' }).window as unknown as Window;
    Object.defineProperty(win.document.documentElement, 'scrollHeight', { value: 2000 });
    win.document.querySelectorAll('a').forEach((el) => {
      (el as Element).getBoundingClientRect = () => ({ left: 10, top: 20, width: 80, height: 24 }) as DOMRect;
    });

    const shot = await captureFull(win, { full: true, scale: 1, maxHeight: 15000, paths: ['/wiki'] }, renderer().render);

    expect(shot.anchors).toEqual([{ src: 'src/Crumb.svelte:9:3', tag: 'a', x: 10, y: 20, w: 80, h: 24, href: '/it/wiki', text: 'W' }]);
  });

  it('counts the data requests the page made that were faked', async () => {
    const win = withLinks();
    Object.defineProperty(win, '__feegaData', { value: { hits: 3 } });

    const shot = await captureFull(win, { full: true, scale: 1, maxHeight: 15000 }, renderer().render);

    expect(shot.hits).toBe(3);
  });

  it('reports none when no files are asked for', async () => {
    const shot = await captureFull(withLinks(), { full: true, scale: 1, maxHeight: 15000 }, renderer().render);

    expect(shot.anchors).toEqual([]);
  });
});

describe('the bridge answering a capture', () => {
  const bridged = (render: (node: Element, options: Record<string, unknown>) => Promise<string>) => {
    const win = page();
    const up: Record<string, unknown>[] = [];
    Object.defineProperty(win, 'parent', { value: { postMessage: (data: Record<string, unknown>) => up.push(data) } });
    installBridge(win, { render } as never);
    const send = (data: Record<string, unknown>) => win.dispatchEvent(new (win as unknown as typeof globalThis).MessageEvent('message', { data, source: win.parent as unknown as Window }));
    return { up, send };
  };

  it('tells the parent the geometry it painted at, once painted', async () => {
    const { render } = renderer();
    const { up } = bridged(render);
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(up).toContainEqual({ type: 'feega:painted', documentHeight: expect.any(Number), path: '/', geometry: expect.objectContaining({ dpr: 1, scrollY: 0, scheme: 'light' }) });
  });

  it('answers a height ask with the document height and the route', () => {
    const { render } = renderer();
    const { up, send } = bridged(render);
    up.length = 0;

    send({ type: 'feega:height-ask' });

    expect(up).toContainEqual({ type: 'feega:height', documentHeight: expect.any(Number), path: '/' });
  });

  it('tells the parent the document height as it changes, even in a frame that never paints', async () => {
    vi.useFakeTimers();
    const { render } = renderer();
    const win = page();
    const up: Record<string, unknown>[] = [];
    let height = 900;
    Object.defineProperty(win, 'parent', { value: { postMessage: (data: Record<string, unknown>) => up.push(data) } });
    Object.defineProperty(win.document.documentElement, 'scrollHeight', { configurable: true, get: () => height });
    installBridge(win, { render } as never);

    vi.advanceTimersByTime(1000);
    height = 5400;
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();

    expect(up.filter((m) => m.type === 'feega:height')).toEqual([{ type: 'feega:height', documentHeight: 900, path: '/' }, { type: 'feega:height', documentHeight: 5400, path: '/' }]);
  });

  it('replies with the picture and the id it was asked for', async () => {
    const { render } = renderer();
    const { up, send } = bridged(render);

    send({ type: 'feega:capture', id: 4 });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(up).toContainEqual({ type: 'feega:captured', id: 4, png: PNG });
  });

  it('replies with the height of the document for a full capture', async () => {
    const { render } = renderer();
    const { up, send } = bridged(render);

    send({ type: 'feega:capture', id: 6, full: true, scale: 0.5, maxHeight: 15000 });

    await vi.waitFor(() => expect(up).toContainEqual(expect.objectContaining({ type: 'feega:captured', id: 6, png: PNG, height: 0, capped: false, anchors: [], hits: 0, geometry: expect.objectContaining({ scheme: 'light' }) })));
  });

  it('replies with the branches of the page and the id it was asked for', async () => {
    const { render } = renderer();
    const { up, send } = bridged(render);

    send({ type: 'feega:branches', id: 9, scale: 1, maxHeight: 15000, settle: 0 });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(up).toContainEqual({ type: 'feega:branched', id: 9, branches: [] });
  });

  it('replies with the reason when the page cannot be drawn', async () => {
    const { up, send } = bridged(async () => {
      throw new Error('tainted canvas');
    });

    send({ type: 'feega:capture', id: 5 });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(up).toContainEqual({ type: 'feega:captured', id: 5, error: 'tainted canvas' });
  });
});
