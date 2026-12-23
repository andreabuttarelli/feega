import { describe, expect, it } from 'vitest';
import { WEBVIEW_TICK_MS, startLease } from './lease';

describe('the editor telling the host it is in use', () => {
  it('posts once after a real press and nothing while it is only open', () => {
    const target = new EventTarget();
    const posts: number[] = [];
    let tick: () => void = () => undefined;
    const stop = startLease(target, () => void posts.push(1), (run, ms) => ((tick = run), expect(ms).toBe(WEBVIEW_TICK_MS), () => undefined));

    tick();
    tick();
    expect(posts).toEqual([]);

    target.dispatchEvent(new Event('pointerdown'));
    tick();
    tick();

    expect(posts).toEqual([1]);
    stop();
  });

  it('stops listening and ticking when torn down', () => {
    const target = new EventTarget();
    let stopped = false;
    const posts: number[] = [];
    let tick: () => void = () => undefined;
    const stop = startLease(target, () => void posts.push(1), (run) => ((tick = run), () => (stopped = true)));

    stop();
    target.dispatchEvent(new Event('keydown'));
    tick();

    expect(stopped).toBe(true);
    expect(posts).toEqual([]);
  });
});
