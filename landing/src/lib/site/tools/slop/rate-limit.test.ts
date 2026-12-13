import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';

describe('the rate limiter', () => {
  const clock = (start = 0) => {
    const state = { now: start };
    return { state, now: () => state.now };
  };

  it('lets a visitor in up to the limit', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now });

    expect([limiter.take('a'), limiter.take('a'), limiter.take('a')].map((r) => r.allowed)).toEqual([true, true, true]);
    expect(limiter.take('a').allowed).toBe(false);
  });

  it('counts each visitor on their own', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });

    expect(limiter.take('a').allowed).toBe(true);
    expect(limiter.take('b').allowed).toBe(true);
    expect(limiter.take('a').allowed).toBe(false);
  });

  it('opens again when the window slides past', () => {
    const { state, now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });

    limiter.take('a');
    state.now = 999;
    expect(limiter.take('a').allowed).toBe(false);
    state.now = 1001;
    expect(limiter.take('a').allowed).toBe(true);
  });

  it('says how long to wait', () => {
    const { state, now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, now });

    limiter.take('a');
    state.now = 15_000;

    expect(limiter.take('a').retryAfterSec).toBe(45);
  });

  it('does not grow without bound', () => {
    const { state, now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now, maxKeys: 10 });

    for (let i = 0; i < 50; i++) {
      state.now += 2000;
      limiter.take(`ip-${i}`);
    }

    expect(limiter.size()).toBeLessThanOrEqual(10);
  });
});
