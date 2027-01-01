import { describe, expect, it } from 'vitest';
import { isTrail, trailsOf, type TextStore } from './trails';

const memoryStore = (initial: string | null = null) => {
  const saves: string[] = [];
  let held = initial;

  const store: TextStore = {
    async load() {
      return held;
    },
    async save(text: string) {
      held = text;
      saves.push(text);
    }
  };

  return { store, saves, read: () => held };
};

const deferred = () => {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });

  return { promise, resolve };
};

describe('isTrail', () => {
  it('recognizes ids starting with trail-', () => {
    expect(isTrail('trail-1')).toBe(true);
    expect(isTrail('trail-abc')).toBe(true);
    expect(isTrail('mac|c1')).toBe(false);
    expect(isTrail('my-trail-1')).toBe(false);
  });
});

describe('trailsOf', () => {
  it('starts empty when nothing is saved', async () => {
    const trails = trailsOf(memoryStore().store);
    await trails.load();

    expect(trails.all()).toEqual([]);
    expect(trails.of('trail-1')).toBeNull();
    expect(trails.holding('mac|c1')).toBeNull();
  });

  it('loads damaged saved text as empty', async () => {
    const trails = trailsOf(memoryStore('{bad json').store);
    await trails.load();

    expect(trails.all()).toEqual([]);
  });

  it('drops empty trails and malformed entries when loading', async () => {
    const raw = JSON.stringify([
      { id: 'trail-empty', legs: [] },
      { id: 'trail-bad', legs: [{ chat: 42, project: 'app' }] },
      { id: 'trail-ok', legs: [{ chat: 'mac|c1', project: 'app' }] }
    ]);
    const trails = trailsOf(memoryStore(raw).store);
    await trails.load();

    expect(trails.all()).toEqual([{ id: 'trail-ok', legs: [{ chat: 'mac|c1', project: 'app' }] }]);
  });

  it('persists begun and moved trails across loads', async () => {
    const backing = memoryStore();
    const first = trailsOf(backing.store);
    await first.begin('trail-1', { chat: 'mac|c1', project: 'one' });
    await first.move('trail-1', { chat: 'mac|c2', project: 'two' });

    const second = trailsOf(backing.store);
    await second.load();

    expect(second.of('trail-1')).toEqual({
      id: 'trail-1',
      legs: [
        { chat: 'mac|c1', project: 'one' },
        { chat: 'mac|c2', project: 'two' }
      ]
    });
    expect(second.holding('mac|c1')?.id).toBe('trail-1');
    expect(second.holding('mac|c2')?.id).toBe('trail-1');
  });

  it('changes nothing when moving to the chat already last', async () => {
    const backing = memoryStore();
    const trails = trailsOf(backing.store);
    let calls = 0;
    trails.watch(() => {
      calls += 1;
    });

    await trails.begin('trail-1', { chat: 'mac|c1', project: 'one' });
    await trails.move('trail-1', { chat: 'mac|c1', project: 'two' });

    expect(calls).toBe(1);
    expect(backing.saves).toHaveLength(1);
    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'mac|c1', project: 'one' }]);
  });

  it('does not create a trail on move when it does not exist', async () => {
    const backing = memoryStore();
    const trails = trailsOf(backing.store);

    await trails.move('trail-missing', { chat: 'mac|c1', project: 'one' });

    expect(trails.all()).toEqual([]);
    expect(backing.saves).toHaveLength(0);
  });

  it('forgets a trail and stops watching after unsubscribe', async () => {
    const backing = memoryStore();
    const trails = trailsOf(backing.store);
    let calls = 0;
    const stop = trails.watch(() => {
      calls += 1;
    });

    await trails.begin('trail-1', { chat: 'mac|c1', project: 'one' });
    stop();
    await trails.forget('trail-1');

    expect(calls).toBe(1);
    expect(trails.all()).toEqual([]);
    expect(backing.saves).toHaveLength(2);
  });

  it('saves every change strictly in order', async () => {
    const firstGate = deferred();
    const order: string[] = [];
    const saved: string[] = [];

    const store: TextStore = {
      async load() {
        return null;
      },
      async save(text: string) {
        const mark = saved.length + 1;
        order.push(`start-${mark}`);
        if (mark === 1) {
          await firstGate.promise;
        }
        saved.push(text);
        order.push(`end-${mark}`);
      }
    };

    const trails = trailsOf(store);
    const p1 = trails.begin('trail-1', { chat: 'c1', project: 'p1' });
    const p2 = trails.move('trail-1', { chat: 'c2', project: 'p2' });
    const p3 = trails.forget('trail-1');

    await Promise.resolve();
    expect(order).toEqual(['start-1']);

    firstGate.resolve();
    await Promise.all([p1, p2, p3]);

    expect(order).toEqual(['start-1', 'end-1', 'start-2', 'end-2', 'start-3', 'end-3']);
    expect(JSON.parse(saved[2])).toEqual([]);
  });

  it('keeps a chat begun while the saved ones were still loading', async () => {
    let answer: (text: string) => void = () => undefined;
    const trails = trailsOf({ load: () => new Promise((resolve) => (answer = resolve)), save: async () => undefined });
    const loading = trails.load();
    await trails.begin('trail-new', { chat: 'c9', project: 'x' });
    answer(JSON.stringify([{ id: 'trail-old', legs: [{ chat: 'c1', project: 'a' }] }]));
    await loading;

    expect(trails.all().map((trail) => trail.id).sort()).toEqual(['trail-new', 'trail-old']);
  });

  it('forgets every trail when the person signs out', async () => {
    const { store, read } = memoryStore();
    const trails = trailsOf(store);
    await trails.begin('trail-1', { chat: 'a', project: 'site' });

    await trails.forgetAll();

    expect(trails.all()).toEqual([]);
    expect(read()).toBe('[]');
  });
});
