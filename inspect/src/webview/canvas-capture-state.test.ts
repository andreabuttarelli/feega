import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAGE_STATE } from '../messages';
import { capturer, liveSnap } from './canvas-capture';
import { StateWay, type SnapJob } from './canvas-snaps';

const fake = vi.hoisted(() => ({ hits: 1 }));
const branches = [{ id: 'b1', parent: null, label: 'Menu', kind: 'menu', src: null, x: 0, y: 0, w: 1, h: 1, url: 'data:b', height: 900, capped: false }];

vi.mock('./canvas-shot', () => ({ fullShotOf: vi.fn(async () => ({ snap: { url: 'data:p', height: 900, capped: false, hits: fake.hits } })), branchesOfFrame: vi.fn(async () => branches), originOfFrame: () => 'http://localhost', stillBlank: () => false }));

type Frame = { name: string; style: Record<string, string>; src: string; contentWindow: { postMessage: ReturnType<typeof vi.fn> }; setAttribute: () => void; addEventListener: (name: string, fn: () => void) => void; remove: () => void };

function stage() {
  const frame: Frame = { name: '', style: {}, src: '', contentWindow: { postMessage: vi.fn() }, setAttribute: () => undefined, addEventListener: (_name, fn) => queueMicrotask(fn), remove: vi.fn() };
  vi.stubGlobal('document', { createElement: () => frame, body: { appendChild: () => undefined } });
  vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });

  return frame;
}

const BASE = 'http://localhost:4700/preview/5173/';
const job = (extra: Partial<SnapJob> = {}) => ({ target: '/about', device: { w: 1440, h: 900 }, ...extra }) as SnapJob;
const pause = () => vi.advanceTimersByTimeAsync(2000);

afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers(), (fake.hits = 1)));

describe('capturer for a state', () => {
  it('visits the not found page instead of the route', async () => {
    vi.useFakeTimers();
    const frame = stage();

    const done = capturer(BASE)(job({ state: { way: StateWay.Visit, kind: 'not-found' } }));
    await pause();
    await done;

    expect(frame.src).toBe(`${BASE}__feega-not-found`);
  });

  it('asks the page to force the state, and puts it back once it has drawn it', async () => {
    vi.useFakeTimers();
    const frame = stage();

    const done = capturer(BASE)(job({ state: { way: StateWay.Force, kind: 'loading' } }));
    await pause();
    await done;

    expect(frame.contentWindow.postMessage.mock.calls.map(([message]) => message)).toEqual([
      { type: PAGE_STATE, state: 'loading' },
      { type: PAGE_STATE, state: 'default' }
    ]);
  });

  it('sends no state for a plain page', async () => {
    vi.useFakeTimers();
    const frame = stage();

    const done = capturer(BASE)(job());
    await pause();
    await done;

    expect(frame.contentWindow.postMessage).not.toHaveBeenCalled();
  });

  it('attaches the branches when asked for them', async () => {
    vi.useFakeTimers();
    stage();

    const done = capturer(BASE)(job({ branches: true }));
    await pause();

    expect(await done).toMatchObject({ branches });
  });

  it('leaves branches out when not asked', async () => {
    vi.useFakeTimers();
    stage();

    const done = capturer(BASE)(job());
    await pause();

    expect((await done)?.branches).toBeUndefined();
  });

  it('names the frame after the data state, so only this frame fakes its requests', async () => {
    vi.useFakeTimers();
    const frame = stage();

    const done = capturer(BASE)(job({ state: { way: StateWay.Data, kind: 'error' } }));
    await pause();
    await done;

    expect(frame.name).toBe('feega-data:error');
    expect(frame.contentWindow.postMessage).not.toHaveBeenCalled();
  });

  it('gives no picture when the page made no data request to fake', async () => {
    vi.useFakeTimers();
    stage();
    fake.hits = 0;

    const done = capturer(BASE)(job({ state: { way: StateWay.Data, kind: 'loading' } }));
    await pause();

    expect(await done).toBeNull();
  });

  it('gives the picture when a request was faked', async () => {
    vi.useFakeTimers();
    stage();

    const done = capturer(BASE)(job({ state: { way: StateWay.Data, kind: 'empty' } }));
    await pause();

    expect(await done).toMatchObject({ url: 'data:p' });
  });

  it('leaves the name of a plain capture alone', async () => {
    vi.useFakeTimers();
    const frame = stage();

    const done = capturer(BASE)(job());
    await pause();
    await done;

    expect(frame.name).toBe('');
  });
});

import { fullShotOf } from './canvas-shot';

describe('capturer with the browser own picture', () => {
  const real = { png: 'REAL', height: 5000, capped: false };

  it('takes the picture from the browser for a plain page', async () => {
    vi.useFakeTimers();
    const frame = stage();
    const native = vi.fn(async () => real);

    const done = capturer(BASE, () => [], native)(job());
    await pause();
    const snap = await done;

    expect(native).toHaveBeenCalledWith({ url: frame.src, width: 1440, height: 900, scale: 0.5, maxHeight: 15000, messages: [] });
    expect(snap).toMatchObject({ url: 'data:image/png;base64,REAL', height: 5000, capped: false, hits: 1 });
  });

  it('sends the appearance along', async () => {
    vi.useFakeTimers();
    stage();
    const native = vi.fn(async () => real);

    const done = capturer(BASE, () => [{ type: 'dark' }], native)(job());
    await pause();
    await done;

    expect(native).toHaveBeenCalledWith(expect.objectContaining({ messages: [{ type: 'dark' }] }));
  });

  it('keeps the drawn picture for a forced state', async () => {
    vi.useFakeTimers();
    stage();
    const native = vi.fn(async () => real);

    const done = capturer(BASE, () => [], native)(job({ state: { way: StateWay.Force, kind: 'loading' } }));
    await pause();
    const snap = await done;

    expect(native).not.toHaveBeenCalled();
    expect(snap?.url).toBe('data:p');
  });

  it('keeps the drawn picture when the browser gives none', async () => {
    vi.useFakeTimers();
    stage();

    const done = capturer(BASE, () => [], async () => null)(job());
    await pause();

    expect((await done)?.url).toBe('data:p');
  });

  it('does not draw the clone when the browser gives the picture', async () => {
    vi.useFakeTimers();
    stage();

    const done = capturer(BASE, () => [], async () => real)(job());
    await pause();
    await done;

    expect(fullShotOf).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ bare: true }));
  });
});

describe('refreshing a live frame', () => {
  const real = { png: 'REAL', height: 5000, capped: false };

  it('takes the browser picture, with the appearance the frame wears', async () => {
    const frame = stage();
    const native = vi.fn(async () => real);

    const snap = await liveSnap(frame as never, job(), () => [{ type: 'dark' }], native);

    expect(native).toHaveBeenCalledWith(expect.objectContaining({ url: frame.src, messages: [{ type: 'dark' }] }));
    expect(snap).toMatchObject({ url: 'data:image/png;base64,REAL', height: 5000 });
  });

  it('draws the clone when there is no browser picture', async () => {
    const frame = stage();

    expect((await liveSnap(frame as never, job()))?.url).toBe('data:p');
    expect((await liveSnap(frame as never, job(), () => [], async () => null))?.url).toBe('data:p');
  });
});

