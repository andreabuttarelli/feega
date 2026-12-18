import { afterEach, describe, expect, it, vi } from 'vitest';
import { BRANCHED, CAPTURED, REPLAYED } from '../messages';
import { BRANCHES_TIMEOUT_MS, FULL_SHOT_TIMEOUT_MS, SHOT_TIMEOUT_MS, branchesOfFrame, fullShotOf, replayOnFrame, shotOf } from './canvas-shot';
import { setExternalOrigins } from './external-pages';

const ORIGIN = 'http://localhost:5173';

const HEAVY_PAGE_MS = 31000;

function setup() {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  vi.stubGlobal('location', { origin: ORIGIN });
  const posted: { id: number }[] = [];
  const frame = { src: `${ORIGIN}/about`, contentWindow: { postMessage: (m: { id: number }) => posted.push(m) } } as unknown as HTMLIFrameElement;
  const reply = (data: unknown, source: unknown = frame.contentWindow) => target.dispatchEvent(Object.assign(new Event('message'), { data, origin: ORIGIN, source }));

  return { frame, posted, reply };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('shotOf', () => {
  it('asks one frame for its tab and resolves with a data url', async () => {
    const { frame, posted, reply } = setup();
    const shot = shotOf(frame);

    expect(posted[0]).toMatchObject({ type: 'feega:capture' });
    reply({ type: CAPTURED, id: posted[0].id, png: 'iVBORw0K' });

    expect(await shot).toBe('data:image/png;base64,iVBORw0K');
  });

  it('ignores a picture that another frame answered', async () => {
    vi.useFakeTimers();
    const { frame, posted, reply } = setup();
    const shot = shotOf(frame);

    reply({ type: CAPTURED, id: posted[0].id, png: 'other' }, {});
    vi.advanceTimersByTime(SHOT_TIMEOUT_MS);

    expect(await shot).toBeNull();
  });

  it('waits for a heavy page that takes half a minute to draw', async () => {
    vi.useFakeTimers();
    const { frame, posted, reply } = setup();
    const shot = shotOf(frame);

    vi.advanceTimersByTime(HEAVY_PAGE_MS);
    reply({ type: CAPTURED, id: posted[0].id, png: 'iVBORw0K' });

    expect(await shot).toBe('data:image/png;base64,iVBORw0K');
  });

  it('gives up when the frame never answers', async () => {
    vi.useFakeTimers();
    const { frame } = setup();
    const shot = shotOf(frame);

    vi.advanceTimersByTime(SHOT_TIMEOUT_MS);

    expect(await shot).toBeNull();
  });

  it('gives null when the page failed to draw', async () => {
    const { frame, posted, reply } = setup();
    const shot = shotOf(frame);

    reply({ type: CAPTURED, id: posted[0].id, error: 'tainted' });

    expect(await shot).toBeNull();
  });

  it('gives null for a frame without a window', async () => {
    setup();

    expect(await shotOf({ src: '', contentWindow: null } as unknown as HTMLIFrameElement)).toBeNull();
  });
});

describe('fullShotOf', () => {
  const ASK = { scale: 0.5, maxHeight: 15000 };

  it('asks for the whole document at the scale and cap it was given', () => {
    const { frame, posted } = setup();

    void fullShotOf(frame, ASK);

    expect(posted[0]).toMatchObject({ type: 'feega:capture', full: true, scale: 0.5, maxHeight: 15000 });
  });

  it('resolves with the picture and the height of the document', async () => {
    const { frame, posted, reply } = setup();
    const shot = fullShotOf(frame, ASK);

    reply({ type: CAPTURED, id: posted[0].id, png: 'iVBORw0K', height: 4200, capped: false });

    expect(await shot).toEqual({ snap: { url: 'data:image/png;base64,iVBORw0K', height: 4200, capped: false, anchors: [], hits: 0 } });
  });

  it('hands back the geometry the page was drawn at', async () => {
    const { frame, posted, reply } = setup();
    const shot = fullShotOf(frame, ASK);
    const geometry = { width: 1440, height: 900, dpr: 2, scrollY: 0, scheme: 'light' };

    reply({ type: CAPTURED, id: posted[0].id, png: 'p', height: 10, capped: false, geometry });

    expect(await shot).toMatchObject({ snap: { geometry } });
  });

  it('asks for the boxes of the link elements in the files it names', () => {
    const { frame, posted } = setup();

    void fullShotOf(frame, { ...ASK, sources: ['src/Nav.svelte'] });

    expect(posted[0]).toMatchObject({ sources: ['src/Nav.svelte'] });
  });

  it('hands back the boxes the page reported', async () => {
    const { frame, posted, reply } = setup();
    const shot = fullShotOf(frame, ASK);
    const anchors = [{ src: 'src/Nav.svelte:2:3', tag: 'a', x: 1, y: 2, w: 3, h: 4 }];

    reply({ type: CAPTURED, id: posted[0].id, png: 'p', height: 10, capped: false, anchors });

    expect(await shot).toMatchObject({ snap: { anchors } });
  });

  it('says why the page could not be drawn', async () => {
    const { frame, posted, reply } = setup();
    const shot = fullShotOf(frame, ASK);

    reply({ type: CAPTURED, id: posted[0].id, error: 'tainted canvas' });

    expect(await shot).toEqual({ reason: 'tainted canvas' });
  });

  it('says the bridge never answered', async () => {
    vi.useFakeTimers();
    const { frame } = setup();
    const shot = fullShotOf(frame, ASK);

    vi.advanceTimersByTime(FULL_SHOT_TIMEOUT_MS);

    expect(await shot).toEqual({ reason: 'the page did not answer the capture' });
  });

  it('says there is no frame to ask', async () => {
    setup();

    expect(await fullShotOf({ src: '', contentWindow: null } as unknown as HTMLIFrameElement, ASK)).toEqual({ reason: 'the frame has no window' });
  });
});

describe('branchesOfFrame', () => {
  const ASK = { scale: 0.5, maxHeight: 15000 };
  const branch = { id: 'b1', parent: null, label: 'Menu', kind: 'menu', src: 'a.svelte:1:1', x: 1, y: 2, w: 3, h: 4, png: 'iVBO', height: 900, capped: false };

  it('asks the page to open its menus', () => {
    const { frame, posted } = setup();

    void branchesOfFrame(frame, ASK);

    expect(posted[0]).toMatchObject({ type: 'feega:branches', scale: 0.5, maxHeight: 15000 });
  });

  it('hands back each branch with its picture as a data url', async () => {
    const { frame, posted, reply } = setup();
    const found = branchesOfFrame(frame, ASK);

    reply({ type: BRANCHED, id: posted[0].id, branches: [branch] });

    expect(await found).toEqual([{ ...branch, png: undefined, url: 'data:image/png;base64,iVBO' }]);
  });

  it('gives none when the page does not answer, or answers with an error', async () => {
    vi.useFakeTimers();
    const { frame, posted, reply } = setup();
    const silent = branchesOfFrame(frame, ASK);
    vi.advanceTimersByTime(BRANCHES_TIMEOUT_MS);
    const failed = branchesOfFrame(frame, ASK);
    reply({ type: BRANCHED, id: posted[1].id, error: 'boom' });

    expect(await silent).toEqual([]);
    expect(await failed).toEqual([]);
  });
});

describe('replayOnFrame', () => {
  it('names the page a step landed on by the origin that answered', async () => {
    setExternalOrigins([{ id: 'localhost-4001', origin: 'http://localhost:4001', proxy: ORIGIN }]);
    const { frame, posted, reply } = setup();
    const done = replayOnFrame(frame, { kind: 'click', src: 'a:1' });

    reply({ type: REPLAYED, id: posted[0].id, ok: true, url: '/welcome' });

    expect(await done).toEqual({ ok: true, url: '/@localhost-4001/welcome' });
    setExternalOrigins([]);
  });

  it('keeps the path of a page of the project as it is', async () => {
    const { frame, posted, reply } = setup();
    const done = replayOnFrame(frame, { kind: 'click', src: 'a:1' });

    reply({ type: REPLAYED, id: posted[0].id, ok: true, url: '/about' });

    expect(await done).toEqual({ ok: true, url: '/about' });
  });

  it('hands back where the page found the element it was asked to locate', async () => {
    const { frame, posted, reply } = setup();
    const located = replayOnFrame(frame, { kind: 'locate', text: 'Pricing' });

    reply({ type: REPLAYED, id: posted[0].id, ok: true, url: '/', rect: { x: 4, y: 8, w: 40, h: 20 } });

    expect(await located).toEqual({ ok: true, url: '/', rect: { x: 4, y: 8, w: 40, h: 20 } });
  });

  it('hands back where the acted element stood in the view', async () => {
    const { frame, posted, reply } = setup();
    const acted = replayOnFrame(frame, { kind: 'click', src: 'a:1' });

    reply({ type: REPLAYED, id: posted[0].id, ok: true, url: '/', hit: { x: 4, y: 8, w: 40, h: 20 } });

    expect(await acted).toEqual({ ok: true, url: '/', hit: { x: 4, y: 8, w: 40, h: 20 } });
  });

  it('hands back the menu a peek found and how far the page was scrolled', async () => {
    const { frame, posted, reply } = setup();
    const peeked = replayOnFrame(frame, { kind: 'peek', src: 'a:1' });

    reply({ type: REPLAYED, id: posted[0].id, ok: true, url: '/', toggle: { src: 'n:1', name: 'Menu' }, scrollY: 300 });

    expect(await peeked).toEqual({ ok: true, url: '/', toggle: { src: 'n:1', name: 'Menu' }, scrollY: 300 });
  });
});
