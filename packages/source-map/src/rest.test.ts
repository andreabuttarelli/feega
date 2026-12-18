import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { REST_ATTR, nextFrame, restable } from './rest.js';

function pageWindow() {
  const win = new JSDOM('<body><canvas></canvas></body>').window;
  const frames: (() => void)[] = [];
  Object.assign(win, {
    requestAnimationFrame: (run: () => void) => frames.push(run),
    cancelAnimationFrame: () => undefined
  });
  return { win, flushFrame: () => frames.splice(0).forEach((f) => f()) };
}

const loopOf = (win: Window, ticks: number[]) => {
  const tick = () => (ticks.push(ticks.length), win.requestAnimationFrame(tick));
  win.requestAnimationFrame(tick);
};

describe('a resting frame', () => {
  it('holds the page animation loop until it wakes', () => {
    const { win, flushFrame } = pageWindow();
    const frame = restable(win);
    const ticks: number[] = [];
    loopOf(win as unknown as Window, ticks);
    flushFrame();

    frame.rest(true);
    flushFrame();
    flushFrame();
    flushFrame();
    const whileResting = ticks.length;
    frame.rest(false);
    flushFrame();

    expect({ whileResting, awake: ticks.length }).toEqual({ whileResting: 2, awake: 3 });
  });

  it('still runs the bridge frames, so outlines and paint signals keep working', () => {
    const { win, flushFrame } = pageWindow();
    restable(win).rest(true);
    let ran = false;

    nextFrame(win)(() => (ran = true));
    flushFrame();

    expect(ran).toBe(true);
  });

  it('pauses CSS animations while resting and resumes them on wake', () => {
    const { win } = pageWindow();
    const frame = restable(win);

    frame.rest(true);
    const paused = win.document.querySelectorAll(`style[${REST_ATTR}]`).length;
    frame.rest(false);

    expect({ paused, awake: win.document.querySelectorAll(`style[${REST_ATTR}]`).length }).toEqual({ paused: 1, awake: 0 });
  });

  it('forgets a held frame the page cancels', () => {
    const { win, flushFrame } = pageWindow();
    const frame = restable(win);
    frame.rest(true);
    let ran = false;

    const id = win.requestAnimationFrame(() => (ran = true));
    win.cancelAnimationFrame(id);
    frame.rest(false);
    flushFrame();

    expect(ran).toBe(false);
  });
});
