import { describe, expect, it, vi } from 'vitest';
import { clearWhenHidden, settleOnceAppRuns } from './trail-settle';

const QUIET_MS = 120_000;

function clock() {
  const waits: Array<() => void> = [];
  const asked: number[] = [];

  return { asked, wait: (ms: number) => new Promise<void>((resolve) => (asked.push(ms), waits.push(resolve))), pass: () => waits.splice(0).forEach((resolve) => resolve()) };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the trail stays until the app has run for a while', () => {
  it('does not settle while the dev server is still starting', async () => {
    const settle = vi.fn();
    const time = clock();
    settleOnceAppRuns({ appUp: new Promise(() => undefined), wait: time.wait, settle });
    await tick();

    expect(settle).not.toHaveBeenCalled();
    expect(time.asked).toEqual([]);
  });

  it('does not settle the moment the dev server answers', async () => {
    const settle = vi.fn();
    const time = clock();
    settleOnceAppRuns({ appUp: Promise.resolve(), wait: time.wait, settle });
    await tick();

    expect(time.asked).toEqual([QUIET_MS]);
    expect(settle).not.toHaveBeenCalled();
  });

  it('settles after the quiet window', async () => {
    const settle = vi.fn();
    const time = clock();
    settleOnceAppRuns({ appUp: Promise.resolve(), wait: time.wait, settle });
    await tick();
    time.pass();
    await tick();

    expect(settle).toHaveBeenCalledOnce();
  });

  it('never settles when the dev server failed to start', async () => {
    const settle = vi.fn();
    const time = clock();
    settleOnceAppRuns({ appUp: Promise.reject(new Error('down')), wait: time.wait, settle });
    await tick();
    time.pass();
    await tick();

    expect(settle).not.toHaveBeenCalled();
  });
});

describe('a tab sent to the background is not a crash', () => {
  it('clears the trail when the page is hidden', () => {
    const page = new EventTarget() as EventTarget & { visibilityState: string };
    const clear = vi.fn();
    clearWhenHidden(page, clear);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));

    expect(clear).not.toHaveBeenCalled();

    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));

    expect(clear).toHaveBeenCalledOnce();
  });
});
