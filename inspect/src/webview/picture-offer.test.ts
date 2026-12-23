import type { CachedSnap } from '../host/flows-cache';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pictureOffer, QUIET_MS, REPEAT_MS } from './picture-offer';

const entry = (key: string, url = `data:image/png;base64,${key}`) => ({ key, target: key, files: [], snap: { url, height: 900, capped: false } }) as unknown as CachedSnap;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const send = vi.fn(async () => undefined);
  const encode = vi.fn(async (url: string) => ({ data: url, mime: 'image/webp', kind: 'page' as const, hash: url }));
  const offer = pictureOffer({ source: async (e) => e.snap.url, encode, send });

  return { offer, send, encode };
}

describe('pictureOffer', () => {
  it('waits for the edits to settle before it captures', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('a')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS - 1);

    expect(encode).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2);

    expect(encode).toHaveBeenCalledTimes(1);
  });

  it('takes the page changed last', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('a')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS / 2);
    offer.snaps([entry('b')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);

    expect(encode).toHaveBeenCalledTimes(1);
    expect(encode).toHaveBeenCalledWith('data:image/png;base64,b', 'page');
  });

  it('holds a newer page until the gap has passed, then captures it', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('a')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);
    offer.snaps([entry('b')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);

    expect(encode).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(REPEAT_MS);

    expect(encode).toHaveBeenCalledTimes(2);
    expect(encode).toHaveBeenLastCalledWith('data:image/png;base64,b', 'page');
  });

  it('sends nothing when the picture does not fit the budget', async () => {
    const { offer, send, encode } = setup();
    encode.mockResolvedValueOnce(null as never);

    offer.snaps([entry('a')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);

    expect(send).not.toHaveBeenCalled();
  });

  it('takes the home page when a whole batch of pages arrives', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('/about::desktop'), entry('/::desktop'), entry('/pricing::desktop')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);

    expect(encode).toHaveBeenCalledWith('data:image/png;base64,/::desktop', 'page');
  });

  it('takes the home page when pages arrive one by one', async () => {
    const { offer, encode } = setup();

    offer.snaps([entry('/::desktop')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS / 2);
    offer.snaps([entry('/theme::desktop')]);
    await vi.advanceTimersByTimeAsync(QUIET_MS + 1);

    expect(encode).toHaveBeenCalledWith('data:image/png;base64,/::desktop', 'page');
  });
});
