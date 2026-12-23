import type { CachedSnap } from '../host/flows-cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_MS, PAUSE_MS, pictureOffer } from './picture-offer';

const entry = (key: string) => ({ key, target: key, files: [], snap: { url: `data:image/png;base64,${key}`, height: 900, capped: false } }) as unknown as CachedSnap;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup({ last = null as string | null, today = '2026-12-27', allowed = true } = {}) {
  let taken = last;
  const send = vi.fn(async () => undefined);
  const encode = vi.fn(async (url: string) => ({ data: url, mime: 'image/webp', kind: 'page' as const, hash: url }));
  const offer = pictureOffer({ source: async (e) => e.snap.url, encode, send, allowed: () => allowed, today: () => today, lastDay: () => taken, markDay: (day) => (taken = day) });

  return { offer, send, encode, taken: () => taken };
}

describe('the first picture of a project', () => {
  it('is taken once a page works', async () => {
    const { offer, send, taken } = setup();

    offer.snaps([entry('/::desktop')]);
    await vi.advanceTimersByTimeAsync(FIRST_MS + 1);

    expect(send).toHaveBeenCalledTimes(1);
    expect(taken()).toBe('2026-12-27');
  });

  it('prefers the home page', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('/theme::desktop'), entry('/::desktop')]);
    await vi.advanceTimersByTimeAsync(FIRST_MS + 1);

    expect(encode).toHaveBeenCalledWith('data:image/png;base64,/::desktop', 'page');
  });
});

describe('the pictures after the first', () => {
  it('wait for the person to leave the project', async () => {
    const { offer, send } = setup({ last: '2026-12-26' });

    offer.snaps([entry('/::desktop')]);
    await offer.leave();

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('are taken after five minutes without edits', async () => {
    const { offer, send } = setup({ last: '2026-12-26' });

    offer.snaps([entry('/::desktop')]);
    await vi.advanceTimersByTimeAsync(PAUSE_MS - 1);

    expect(send).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2);

    expect(send).toHaveBeenCalledTimes(1);
  });

  it('are at most one a day', async () => {
    const { offer, send } = setup({ last: '2026-12-27' });

    offer.snaps([entry('/::desktop')]);
    await offer.leave();

    expect(send).not.toHaveBeenCalled();
  });

  it('need something edited that day', async () => {
    const { offer, send } = setup({ last: '2026-12-26' });

    await offer.leave();

    expect(send).not.toHaveBeenCalled();
  });
});

describe('a picture that cannot be taken', () => {
  it('keeps the previous one and tries again later', async () => {
    const { offer, send, taken } = setup({ last: '2026-12-26', allowed: false });

    offer.snaps([entry('/::desktop')]);
    await offer.leave();

    expect(send).not.toHaveBeenCalled();
    expect(taken()).toBe('2026-12-26');
  });
});
