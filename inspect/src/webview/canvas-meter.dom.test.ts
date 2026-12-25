import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUDGET, Verdict, verdictOf } from './canvas-budget';
import { IDLE_MS, meter } from './canvas-meter';

let queue: FrameRequestCallback[] = [];

const frame = () => queue.splice(0).forEach((callback) => callback(0));

beforeEach(() => {
  vi.useFakeTimers();
  queue = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => queue.push(callback));
  vi.stubGlobal('cancelAnimationFrame', () => (queue = []));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the canvas meter', () => {
  it('asks for no frames while nothing moves', () => {
    const gauge = meter();

    vi.advanceTimersByTime(IDLE_MS * 3);

    expect(queue).toHaveLength(0);
    gauge.stop();
  });

  it('counts frames while a gesture is on and stops asking for them after it ends', () => {
    const gauge = meter();

    window.dispatchEvent(new Event('wheel'));
    frame();
    frame();
    expect(queue).toHaveLength(1);

    vi.advanceTimersByTime(IDLE_MS + 1);
    frame();

    expect(queue).toHaveLength(0);
    gauge.stop();
  });

  it('reads an idle canvas as holding, never as slow', () => {
    const gauge = meter();

    vi.advanceTimersByTime(1000);

    expect(verdictOf(gauge.sample())).toBe(Verdict.Hold);
    expect(gauge.sample().fps).toBeGreaterThanOrEqual(BUDGET.shrinkFps);
    gauge.stop();
  });
});
