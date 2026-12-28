import { describe, expect, it } from 'vitest';
import { loadedFrame, whenLoaded } from './board-inside';

const sameOrigin = { contentWindow: { location: { href: 'http://editor/' } } } as unknown as HTMLIFrameElement;
const crossOrigin = { contentWindow: { get location(): never { throw new Error('cross-origin'); } } } as unknown as HTMLIFrameElement;

describe('a board frame that has loaded its page', () => {
  it('is cross origin, the editor own document is not yet the frame', () => {
    expect(loadedFrame(sameOrigin)).toBe(false);
    expect(loadedFrame(crossOrigin)).toBe(true);
  });

  it('is waited for before a picture is asked, instead of timing out on each frame', async () => {
    let looks = 0;
    const find = () => (++looks < 3 ? sameOrigin : crossOrigin);

    expect(await whenLoaded(find, { tries: 10, gapMs: 0 })).toBe(crossOrigin);
    expect(looks).toBe(3);
  });

  it('gives up after its tries and says there is nothing loaded', async () => {
    expect(await whenLoaded(() => sameOrigin, { tries: 3, gapMs: 0 })).toBeNull();
  });
});
