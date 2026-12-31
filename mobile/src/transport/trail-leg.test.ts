import { describe, expect, it } from 'vitest';
import { legOf, linkTarget, OneChatMode } from './trail-leg';
import { isTrail, newTrailId, trailsOf, type TextStore } from './trails';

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

describe('legOf', () => {
  it('returns the last leg and follows a move', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });

    expect(legOf(trails, 'trail-1')).toEqual({ chat: 'mac|c1', project: 'site' });

    await trails.move('trail-1', { chat: 'mac|c2', project: 'shop' });

    expect(legOf(trails, 'trail-1')).toEqual({ chat: 'mac|c2', project: 'shop' });
  });

  it('returns the raw id when ONE_CHAT is off or id is not a trail', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });

    expect(legOf(trails, 'trail-1', OneChatMode.Off)).toEqual({ chat: 'trail-1' });
    expect(legOf(trails, 'mac|c1', OneChatMode.On)).toEqual({ chat: 'mac|c1' });
  });
});

describe('linkTarget', () => {
  it('resolves an inner chat link to its trail when on', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });
    await trails.move('trail-1', { chat: 'mac|c2', project: 'shop' });

    expect(linkTarget(trails, 'mac|c1', OneChatMode.On)).toBe('trail-1');
    expect(linkTarget(trails, 'mac|c2', OneChatMode.On)).toBe('trail-1');
    expect(linkTarget(trails, 'mac|other', OneChatMode.On)).toBe('mac|other');
  });

  it('leaves inner chat links unchanged when off', async () => {
    const trails = trailsOf(memoryStore());
    await trails.begin('trail-1', { chat: 'mac|c1', project: 'site' });

    expect(linkTarget(trails, 'mac|c1', OneChatMode.Off)).toBe('mac|c1');
  });
});

describe('newTrailId', () => {
  it('produces ids starting with trail-', () => {
    const first = newTrailId();
    const second = newTrailId();

    expect(isTrail(first)).toBe(true);
    expect(isTrail(second)).toBe(true);
  });
});
