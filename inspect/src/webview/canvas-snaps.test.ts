import { describe, expect, it, vi } from 'vitest';
import { snapFor, snapQueue, type Snap, type SnapJob, type StoredSnap } from './canvas-snaps';
import { sessionSnaps } from './canvas-session';
import type { Geometry } from './canvas-geometry';

const job = (key: string, x: number, target = `/${key}`): SnapJob => ({ key, target, device: { w: 100, h: 100 }, x, y: 0, width: 100, height: 100 });

const VIEW = { scale: 1, x: 0, y: 0 };
const VIEWPORT = { w: 1000, h: 1000 };

type Pending = { key: string; resolve: (snap: Snap | null) => void };

const flush = async () => {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve();
  }
};

function setup(max = 2) {
  const pending: Pending[] = [];
  const started: string[] = [];
  const changed = vi.fn();
  const queue = snapQueue({
    max,
    capture: (j) => new Promise((resolve) => (started.push(j.key), pending.push({ key: j.key, resolve }))),
    changed
  });
  const finish = async (key: string, height = 2000) => {
    pending.findLast((p) => p.key === key)!.resolve({ url: `png:${key}`, height, capped: false });
    await flush();
  };

  return { queue, started, finish, changed, pending };
}

describe('snapQueue while the hand moves', () => {
  it('drops the hidden pages it was photographing and takes them again when the hand stops', async () => {
    const signals: AbortSignal[] = [];
    const started: string[] = [];
    const answers: ((snap: Snap | null) => void)[] = [];
    const queue = snapQueue({ max: 1, capture: (j, signal) => (started.push(j.key), signals.push(signal), new Promise((resolve) => answers.push(resolve))), changed: () => undefined });
    queue.want([job('near', 0)], VIEW, VIEWPORT);

    queue.hold(true);
    answers[0](null);
    await flush();
    expect(signals[0].aborted).toBe(true);
    expect([started, [...queue.failed]]).toEqual([['near'], []]);

    queue.hold(false);
    expect(started).toEqual(['near', 'near']);
  });

  it('lets the pictures of the open page finish', () => {
    const signals: AbortSignal[] = [];
    const queue = snapQueue({ max: 1, capture: (_, signal) => (signals.push(signal), new Promise(() => undefined)), changed: () => undefined });
    queue.want([job('phone', 0)], VIEW, VIEWPORT, ['phone']);

    queue.hold(true);

    expect(signals[0].aborted).toBe(false);
  });
});

describe('a canvas with many large pages', () => {
  it('keeps every picture and takes each one once', async () => {
    sessionSnaps.clear();
    const jobs = Array.from({ length: 90 }, (_, i) => job(`page-${i}`, i));
    const started: string[] = [];
    const picture = `data:image/png;base64,${'A'.repeat(600_000)}`;
    const queue = snapQueue({ max: 2, store: sessionSnaps, capture: async (j) => (started.push(j.key), started.length > jobs.length * 2 ? new Promise<null>(() => undefined) : { url: picture, height: 900, capped: false }), changed: () => undefined });

    queue.want(jobs, VIEW, VIEWPORT);
    for (let i = 0; i < jobs.length * 3; i++) {
      await flush();
    }

    expect([started.length, queue.snaps.size]).toEqual([jobs.length, jobs.length]);
    sessionSnaps.clear();
  });
});

describe('snapQueue ordering', () => {
  it('starts the urgent frames in the order given', () => {
    const { queue, started } = setup(1);

    queue.want([job('xl', 0), job('desktop', 100), job('phone', 200)], VIEW, VIEWPORT, ['desktop', 'phone', 'xl']);

    expect(started).toEqual(['desktop', 'phone', 'xl']);
  });

  it('starts the frames nearest the viewport centre first', () => {
    const { queue, started } = setup();

    queue.want([job('far', 4000), job('mid', 800), job('centre', 450)], VIEW, VIEWPORT);

    expect(started).toEqual(['centre', 'mid']);
  });

  it('puts frames on screen before frames off screen', () => {
    const { queue, started } = setup(1);

    queue.want([job('off', 5000), job('on', 880)], VIEW, VIEWPORT);

    expect(started).toEqual(['on']);
  });

  it('starts frames even when the canvas is zoomed far out', () => {
    const { queue, started } = setup();

    queue.want([job('a', 0), job('b', 100), job('c', 200)], { scale: 0.02, x: 0, y: 0 }, VIEWPORT);

    expect(started).toHaveLength(2);
  });

  it('never runs more than the maximum at once and starts the next as one finishes', async () => {
    const { queue, started, finish } = setup();
    queue.want([job('a', 0), job('b', 150), job('c', 300), job('d', 450)], VIEW, VIEWPORT);

    expect(started).toHaveLength(2);
    await finish(started[0]);

    expect(started).toHaveLength(3);
  });

  it('captures every frame in the end, however far', async () => {
    const { queue, started, finish } = setup();
    const jobs = Array.from({ length: 9 }, (_, i) => job(`f${i}`, i * 5000));
    queue.want(jobs, VIEW, VIEWPORT);

    while (queue.snaps.size < jobs.length) {
      await finish(started.find((key) => !queue.snaps.has(key))!);
    }

    expect(new Set(queue.snaps.keys())).toEqual(new Set(jobs.map((j) => j.key)));
  });

  it('follows the view: a later call reorders what starts next', async () => {
    const { queue, started, finish } = setup(1);
    const jobs = [job('a', 0), job('b', 3000), job('c', 6000)];
    queue.want(jobs, VIEW, VIEWPORT);
    queue.want(jobs, { scale: 1, x: -5800, y: 0 }, VIEWPORT);
    await finish('a');

    expect(started).toEqual(['a', 'c']);
  });
});

describe('snapQueue results', () => {
  it('keeps a snapshot and does not capture it twice', async () => {
    const { queue, started, finish, changed } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    await finish('a', 3100);
    queue.want([job('a', 0)], VIEW, VIEWPORT);

    expect(queue.snaps.get('a')).toEqual({ url: 'png:a', height: 3100, capped: false, target: '/a', device: { w: 100, h: 100 } });
    expect(started).toEqual(['a']);
    expect(changed).toHaveBeenCalled();
  });

  it('recaptures when the frame now shows another page', async () => {
    const { queue, started, finish } = setup();
    queue.want([job('a', 0, '/blog/one')], VIEW, VIEWPORT);
    await finish('a');
    queue.want([job('a', 0, '/blog/two')], VIEW, VIEWPORT);

    expect(started).toEqual(['a', 'a']);
  });

  it('records a failure, keeps it out of the cache and does not retry in a loop', async () => {
    const { queue, started, pending } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    pending[0].resolve(null);
    await flush();
    queue.want([job('a', 0)], VIEW, VIEWPORT);

    expect(queue.snaps.has('a')).toBe(false);
    expect(queue.failed.has('a')).toBe(true);
    expect(started).toEqual(['a']);
  });
});

describe('snapQueue store', () => {
  it('starts from the snapshots a previous queue left in the store', () => {
    const store = new Map([['a', { url: 'png:a', height: 900, capped: false, target: '/a', device: { w: 100, h: 100 } }]]);
    const started: string[] = [];
    const queue = snapQueue({ max: 2, store, capture: async (j) => (started.push(j.key), null), changed: () => undefined });

    queue.want([job('a', 0)], VIEW, VIEWPORT);

    expect(started).toEqual([]);
  });
});

describe('snapQueue invalidation', () => {
  it('captures a changed route again', async () => {
    const { queue, started, finish } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    await finish('a');

    queue.invalidate(['a']);

    expect(started).toEqual(['a', 'a']);
  });

  it('keeps the old picture on screen until the new one arrives', async () => {
    const { queue, finish } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    await finish('a');
    queue.invalidate(['a']);

    expect(queue.snaps.get('a')?.url).toBe('png:a');
  });

  it('throws away a capture that was running when the file changed', async () => {
    const { queue, started, pending } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    queue.invalidate(['a']);
    pending[0].resolve({ url: 'stale', height: 1, capped: false });
    await flush();

    expect(queue.snaps.get('a')?.url).not.toBe('stale');
    expect(started).toEqual(['a', 'a']);
  });

  it('retries a failed frame after its file changed', async () => {
    const { queue, started, pending } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    pending[0].resolve(null);
    await flush();
    queue.invalidate(['a']);

    expect(started).toEqual(['a', 'a']);
  });
});

describe('snapFor', () => {
  const stored = (target: string): StoredSnap => ({ url: 'u', height: 1, capped: false, target });

  it('gives the picture of the concrete path the card now shows', () => {
    expect(snapFor({ '/blog/[slug]::desktop': stored('/blog/a') }, '/blog/[slug]::desktop', '/blog/a')?.url).toBe('u');
  });

  it('never gives the picture of a value the picker has moved away from', () => {
    expect(snapFor({ '/blog/[slug]::desktop': stored('/blog/a') }, '/blog/[slug]::desktop', '/blog/b')).toBeUndefined();
  });
});

describe('snapQueue holding', () => {
  it('starts nothing while held, and resumes when released', () => {
    const { queue, started } = setup();
    queue.hold(true);
    queue.want([job('a', 0), job('b', 100)], VIEW, VIEWPORT);

    expect(started).toEqual([]);

    queue.hold(false);

    expect([...started].sort()).toEqual(['a', 'b']);
  });

  it('lets a running capture finish while held', async () => {
    const { queue, started, finish } = setup(1);
    queue.want([job('a', 0), job('b', 100)], VIEW, VIEWPORT);
    queue.hold(true);
    await finish(started[0]);

    expect(started).toHaveLength(1);
    expect(queue.snaps.has(started[0])).toBe(true);
  });
});

describe('snapQueue resting', () => {
  it('starts nothing while at rest, and resumes when it wakes', () => {
    const { queue, started } = setup();
    queue.rest(true);
    queue.want([job('a', 0), job('b', 100)], VIEW, VIEWPORT);

    expect(started).toEqual([]);

    queue.rest(false);

    expect([...started].sort()).toEqual(['a', 'b']);
  });

  it('stays at rest when an interaction releases its hold', () => {
    const { queue, started } = setup();
    queue.rest(true);
    queue.hold(true);
    queue.want([job('a', 0)], VIEW, VIEWPORT);

    queue.hold(false);

    expect(started).toEqual([]);
  });

  it('lets a running capture finish while at rest', async () => {
    const { queue, started, finish } = setup(1);
    queue.want([job('a', 0), job('b', 100)], VIEW, VIEWPORT);
    queue.rest(true);
    await finish(started[0]);

    expect(started).toHaveLength(1);
  });
});

describe('a picture taken from the live frame', () => {
  const GEOMETRY: Geometry = { width: 100, height: 100, dpr: 2, scrollY: 0, scheme: 'light' };
  const live = (url: string): Snap => ({ url, height: 100, capped: false, geometry: GEOMETRY });

  it('replaces the picture of the frame and tells the canvas', () => {
    const { queue, changed } = setup();

    queue.adopt(job('a', 0), live('png:live'));

    expect(queue.snaps.get('a')).toMatchObject({ url: 'png:live', target: '/a', geometry: GEOMETRY });
    expect(changed).toHaveBeenCalledOnce();
  });

  it('keeps the branches the hidden capture found, which a live frame cannot', () => {
    const { queue } = setup();
    const branches = [{ id: 'b' }] as never;
    queue.adopt(job('a', 0), { ...live('png:first'), branches });

    queue.adopt(job('a', 0), live('png:live'));

    expect(queue.snaps.get('a')?.branches).toBe(branches);
  });

  it('is not overwritten by a hidden capture that was already running', async () => {
    const { queue, finish } = setup();
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    queue.adopt(job('a', 0), live('png:live'));
    await finish('a');

    expect(queue.snaps.get('a')?.url).toBe('png:live');
  });

  it('leaves a page that changed to the hidden capture, which also redraws its branches', async () => {
    const { queue, finish } = setup();
    queue.adopt(job('a', 0), live('png:before'));
    queue.invalidate(['a']);

    queue.adopt(job('a', 0), live('png:stale'));
    queue.want([job('a', 0)], VIEW, VIEWPORT);
    await finish('a');

    expect(queue.snaps.get('a')?.url).toBe('png:a');
  });
});

describe('snapQueue stale pictures', () => {
  const sized = (key: string, w: number): SnapJob => ({ ...job(key, 0), device: { w, h: 100 } });

  it('retakes a picture whose frame changed size', async () => {
    const { queue, started, finish } = setup();
    queue.want([sized('a', 390)], VIEW, VIEWPORT);
    await finish('a');

    queue.want([sized('a', 768)], VIEW, VIEWPORT);

    expect(started).toEqual(['a', 'a']);
  });

  it('keeps a picture taken at the same size', async () => {
    const { queue, started, finish } = setup();
    queue.want([sized('a', 768)], VIEW, VIEWPORT);
    await finish('a');

    queue.want([sized('a', 768)], VIEW, VIEWPORT);

    expect(started).toEqual(['a']);
  });

  it('calls a picture stale from the change until its retake lands', async () => {
    const { queue, finish } = setup();
    queue.want([sized('a', 768)], VIEW, VIEWPORT);
    await finish('a');
    expect(queue.stale()).toEqual([]);

    queue.invalidate(['a']);
    expect(queue.stale()).toEqual(['a']);

    await finish('a');
    expect(queue.stale()).toEqual([]);
  });

  it('calls a picture of another size stale while the new one is taken', async () => {
    const { queue, finish } = setup();
    queue.want([sized('a', 390)], VIEW, VIEWPORT);
    await finish('a');

    queue.want([sized('a', 768)], VIEW, VIEWPORT);

    expect(queue.stale()).toEqual(['a']);
  });
});

