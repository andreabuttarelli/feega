import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { nextFrame, restable } from './rest.js';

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

  it('pauses running animations while resting and plays them again on wake', () => {
    const { win } = pageWindow();
    const animation = () => {
      const a = { playState: 'running', pause: () => (a.playState = 'paused'), play: () => (a.playState = 'running') };
      return a;
    };
    const running = animation();
    const finished = { ...animation(), playState: 'finished' };
    Object.assign(win.document, { getAnimations: () => [running, finished] });
    const frame = restable(win);

    frame.rest(true);
    const whileResting = running.playState;
    frame.rest(false);

    expect({ whileResting, awake: running.playState, finished: finished.playState }).toEqual({ whileResting: 'paused', awake: 'running', finished: 'finished' });
  });

  it('does not touch an animation the page paused itself', () => {
    const { win } = pageWindow();
    const own = { playState: 'paused', pause: () => undefined, play: () => (own.playState = 'running') };
    Object.assign(win.document, { getAnimations: () => [own] });
    const frame = restable(win);

    frame.rest(true);
    frame.rest(false);

    expect(own.playState).toBe('paused');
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
