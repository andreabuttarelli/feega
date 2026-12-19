import { describe, expect, it } from 'vitest';
import { visualShots } from './visual-shots';

type Kept = { change: number; before: string | null; after: string | null };

const HERO = 'src/Hero.svelte:4:2';
const NAV = 'src/Nav.svelte:2:1';

function setup(options: { shots?: (string | null)[]; found?: () => Promise<boolean> } = {}) {
  const queue = [...(options.shots ?? ['pic-1', 'pic-2', 'pic-3'])];
  const kept: Kept[] = [];
  const log: string[] = [];
  const shots = visualShots({
    shoot: async (source) => (log.push(`shoot ${source}`), queue.shift() ?? null),
    found: options.found ?? (async (source) => (log.push(`found ${source}`), true)),
    wait: async () => undefined,
    keep: (change, before, after) => void kept.push({ change, before, after })
  });

  return { shots, kept, log };
}

describe('visualShots', () => {
  it('pairs the picture taken at selection with the one taken after the edit settled', async () => {
    const { shots, kept } = setup();

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: 'pic-1', after: 'pic-2' }]);
  });

  it('shoots the edited element, not whatever is selected when the page has settled', async () => {
    const { shots, log } = setup();

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.baseline(NAV);
    await shots.settled(7);

    expect(log).toEqual([`shoot ${HERO}`, `shoot ${NAV}`, `found ${HERO}`, `shoot ${HERO}`]);
  });

  it('keeps the before picture taken before the edit even when the selection moved on first', async () => {
    const { shots, kept } = setup({ shots: ['hero-before', 'nav-pic', 'hero-after'] });

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.baseline(NAV);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: 'hero-before', after: 'hero-after' }]);
  });

  it('freezes the before picture when the write starts, not when the page settles', async () => {
    const { shots, kept } = setup({ shots: ['old', 'new'] });

    await shots.baseline(HERO);
    shots.writing(HERO);
    shots.writing(HERO);
    await shots.settled(1);
    await shots.settled(2);

    expect(kept.map((k) => [k.change, k.before])).toEqual([[1, 'old'], [2, 'old']]);
  });

  it('uses the last after picture as the before picture of the next edit', async () => {
    const { shots, kept } = setup();

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.settled(7);
    shots.writing(HERO);
    await shots.settled(8);

    expect(kept.map((k) => [k.change, k.before, k.after])).toEqual([[7, 'pic-1', 'pic-2'], [8, 'pic-2', 'pic-3']]);
  });

  it('takes the edits one after the other when they settle together', async () => {
    const { shots, kept } = setup();

    await shots.baseline(HERO);
    shots.writing(HERO);
    shots.writing(HERO);
    await Promise.all([shots.settled(7), shots.settled(8)]);

    expect(kept.map((k) => [k.change, k.after])).toEqual([[7, 'pic-2'], [8, 'pic-3']]);
  });

  it('keeps the edit with no before picture when the selection picture failed', async () => {
    const { shots, kept } = setup({ shots: [null, 'pic-2'] });

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: null, after: 'pic-2' }]);
  });

  it('keeps separate baselines per device scope so a phone edit never pairs with a desktop before', async () => {
    const { shots, kept } = setup({ shots: ['desktop-before', 'phone-before', 'phone-after'] });

    await shots.baseline(HERO, '/::desktop');
    await shots.baseline(HERO, '/::phone');
    shots.writing(HERO, '/::phone');
    await shots.settled(9);

    expect(kept).toEqual([{ change: 9, before: 'phone-before', after: 'phone-after' }]);
  });

  it('keeps the edit with no after picture when the page never gave the element back', async () => {
    const { shots, kept } = setup({ found: () => new Promise(() => undefined) });

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: 'pic-1', after: null }]);
  });

  it('does not use a picture of another element as the before picture', async () => {
    const { shots, kept } = setup();

    await shots.baseline(HERO);
    shots.writing(NAV);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: null, after: 'pic-2' }]);
  });

  it('never shoots the page root or body', async () => {
    const { shots, kept, log } = setup();

    await shots.baseline('(html):0');
    shots.writing('(body):0');
    await shots.settled(7);
    shots.writing('(html):0');
    await shots.settled(8);

    expect(log).toEqual([]);
    expect(kept).toEqual([{ change: 7, before: null, after: null }, { change: 8, before: null, after: null }]);
  });

  it('forgets the oldest write when it failed', async () => {
    const { shots, kept } = setup();

    await shots.baseline(HERO);
    shots.writing(HERO);
    shots.refused();
    shots.writing(HERO);
    await shots.settled(7);

    expect(kept).toEqual([{ change: 7, before: 'pic-1', after: 'pic-2' }]);
  });

  it('ignores a settled change that nobody announced', async () => {
    const { shots, kept } = setup();

    await shots.settled(7);

    expect(kept).toEqual([]);
  });

  it('does not shoot again for an element it already has a picture of', async () => {
    const { shots, log } = setup();

    await shots.baseline(HERO);
    await shots.baseline(HERO);

    expect(log).toEqual([`shoot ${HERO}`]);
  });

  it('takes no picture when nothing is selected', async () => {
    const { shots, log } = setup();

    await shots.baseline(null);

    expect(log).toEqual([]);
  });

  it('survives a shoot that throws', async () => {
    const kept: Kept[] = [];
    const shots = visualShots({
      shoot: async () => {
        throw new Error('page gone');
      },
      found: async () => true,
      wait: async () => undefined,
      keep: (change, before, after) => void kept.push({ change, before, after })
    });

    await shots.baseline(HERO);
    shots.writing(HERO);
    await shots.settled(1);

    expect(kept).toEqual([{ change: 1, before: null, after: null }]);
  });
});
