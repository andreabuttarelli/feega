import { afterEach, describe, expect, it } from 'vitest';
import { EDGE_PX, guardTouch, panStartsOn } from './canvas-touch';

afterEach(() => {
  document.body.innerHTML = '';
});

function canvas() {
  document.body.innerHTML = '<div id="root"><div class="item"><img class="pic" /><span class="note">hi</span><span class="grip"></span><textarea></textarea></div></div>';
  const root = document.getElementById('root')!;
  const stop = guardTouch(root);

  return { root, stop, at: (selector: string) => root.querySelector(selector)! };
}

const event = (type: string, target: Element) => {
  const made = new Event(type, { bubbles: true, cancelable: true });
  target.dispatchEvent(made);

  return made;
};

describe('guardTouch', () => {
  it('keeps the page from scrolling under a finger on the canvas', () => {
    const { at } = canvas();

    expect(event('touchmove', at('.pic')).defaultPrevented).toBe(true);
  });

  it('lets a finger move inside a text field', () => {
    const { at } = canvas();

    expect(event('touchmove', at('textarea')).defaultPrevented).toBe(false);
  });

  it.each(['gesturestart', 'gesturechange', 'gestureend'])('stops Safari from zooming the page on %s', (type) => {
    const { at } = canvas();

    expect(event(type, at('.note')).defaultPrevented).toBe(true);
  });

  it('stops listening once released', () => {
    const { at, stop } = canvas();
    stop();

    expect(event('touchmove', at('.pic')).defaultPrevented).toBe(false);
  });

  it('takes a touch that starts at the screen edge so the back swipe does not', () => {
    const { at } = canvas();
    const made = new Event('touchstart', { bubbles: true, cancelable: true }) as Event & { touches: { clientX: number }[] };
    made.touches = [{ clientX: EDGE_PX - 1 }];
    at('.pic').dispatchEvent(made);

    expect(made.defaultPrevented).toBe(true);
  });

  it('leaves a touch away from the edge alone', () => {
    const { at } = canvas();
    const made = new Event('touchstart', { bubbles: true, cancelable: true }) as Event & { touches: { clientX: number }[] };
    made.touches = [{ clientX: window.innerWidth / 2 }];
    at('.pic').dispatchEvent(made);

    expect(made.defaultPrevented).toBe(false);
  });
});

describe('panStartsOn', () => {
  it('pans from an image and from a note', () => {
    const { root, at } = canvas();

    expect(panStartsOn(at('.pic'), root)).toBe(true);
    expect(panStartsOn(at('.note'), root)).toBe(true);
    expect(panStartsOn(root, root)).toBe(true);
  });

  it('does not pan from a resize handle or a text field', () => {
    const { root, at } = canvas();

    expect(panStartsOn(at('.grip'), root)).toBe(false);
    expect(panStartsOn(at('textarea'), root)).toBe(false);
  });

  it('does not pan from outside the canvas', () => {
    const { root } = canvas();
    const outside = document.createElement('div');
    document.body.append(outside);

    expect(panStartsOn(outside, root)).toBe(false);
    expect(panStartsOn(null, root)).toBe(false);
  });
});
