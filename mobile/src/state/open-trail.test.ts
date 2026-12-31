import { describe, expect, it } from 'vitest';
import { OneChatMode } from '../transport/trail-leg';
import { trailsOf, type TextStore } from '../transport/trails';
import { openedFor, openOrReuse } from './open-trail';

const memoryStore = (): TextStore => {
  let held: string | null = null;

  return {
    async load() {
      return held;
    },
    async save(text: string) {
      held = text;
    }
  };
};

describe('openOrReuse', () => {
  it('begins a single trail even when called twice for the same chat', async () => {
    const trails = trailsOf(memoryStore());
    let made = 0;
    const nextId = () => `trail-${++made}`;

    const first = await openOrReuse(trails, 'mac|c1', 'site', nextId);
    const second = await openOrReuse(trails, 'mac|c1', 'site', nextId);

    expect(first).toBe('trail-1');
    expect(second).toBe('trail-1');
    expect(trails.all()).toHaveLength(1);
    expect(trails.of('trail-1')?.legs).toEqual([{ chat: 'mac|c1', project: 'site' }]);
  });
});

describe('openedFor', () => {
  it('stays on the page with a trail when ONE_CHAT is on', async () => {
    const trails = trailsOf(memoryStore());

    const result = await openedFor(trails, 'mac|c1', 'site', OneChatMode.On, () => 'trail-1');

    expect(result).toEqual({ id: 'trail-1', stay: true });
    expect(trails.holding('mac|c1')?.id).toBe('trail-1');
  });

  it('keeps the original chat and creates no trail when ONE_CHAT is off', async () => {
    const trails = trailsOf(memoryStore());

    const result = await openedFor(trails, 'mac|c1', 'site', OneChatMode.Off, () => 'trail-1');

    expect(result).toEqual({ id: 'mac|c1', stay: false });
    expect(trails.all()).toEqual([]);
  });
});
