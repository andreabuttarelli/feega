import { describe, expect, it, vi } from 'vitest';
import { frameBatch } from './frame-batch';

const setup = () => {
  const frames: (() => void)[] = [];
  let state = 0;
  const commit = vi.fn((next: number) => (state = next));
  const push = frameBatch<number, number>({ read: () => state, step: (current, delta) => current + delta, commit, schedule: (run) => void frames.push(run) });

  return { push, commit, frames, state: () => state };
};

describe('batching input to one commit per frame', () => {
  it('commits once for many events in the same frame', () => {
    const { push, commit, frames, state } = setup();
    push(1);
    push(2);
    push(3);

    expect(commit).not.toHaveBeenCalled();
    frames.splice(0).forEach((run) => run());
    expect(commit).toHaveBeenCalledTimes(1);
    expect(state()).toBe(6);
  });

  it('schedules a new frame after a commit', () => {
    const { push, commit, frames } = setup();
    push(1);
    frames.splice(0).forEach((run) => run());
    push(1);
    frames.splice(0).forEach((run) => run());

    expect(commit).toHaveBeenCalledTimes(2);
  });

  it('schedules one frame for a burst', () => {
    const { push, frames } = setup();
    push(1);
    push(1);

    expect(frames).toHaveLength(1);
  });

  it('commits at once when flushed', () => {
    const { push, commit, state } = setup();
    push(4);
    push.flush();

    expect(commit).toHaveBeenCalledTimes(1);
    expect(state()).toBe(4);
  });
});
