import { afterEach, describe, expect, it } from 'vitest';
import { wheelOf } from './canvas-view';
import { replayOn } from './page-input';
import { pinchAsWheel } from './pinch';

const AT = { clientX: 40, clientY: 30 };

let stop = () => {};

afterEach(() => {
  stop();
  document.body.innerHTML = '';
});

function canvas(touchPoints = 0) {
  document.body.innerHTML = '<div id="canvas"></div>';
  const node = document.getElementById('canvas')!;
  const wheels: WheelEvent[] = [];
  node.addEventListener('wheel', (e) => wheels.push(e));
  stop = pinchAsWheel(window, touchPoints);
  const gesture = (type: string, scale: number) => {
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { scale, ...AT });
    node.dispatchEvent(event);

    return event;
  };
  const zoomed = () => wheels.map(wheelOf).reduce((total, action) => total * (action.kind === 'zoom' ? action.factor : 1), 1);

  return { node, wheels, gesture, zoomed };
}

describe('a trackpad pinch in WebKit', () => {
  it('zooms as much as the fingers opened, around the pointer', () => {
    const { wheels, gesture, zoomed } = canvas();

    gesture('gesturestart', 1);
    const change = gesture('gesturechange', 1.2);
    gesture('gesturechange', 1.5);

    expect(zoomed()).toBeCloseTo(1.5);
    expect(change.defaultPrevented).toBe(true);
    expect(wheels[0]).toMatchObject(AT);
  });

  it('starts again from the current zoom on the next pinch', () => {
    const { gesture, zoomed } = canvas();

    gesture('gesturestart', 1);
    gesture('gesturechange', 2);
    gesture('gesturestart', 1);
    gesture('gesturechange', 0.5);

    expect(zoomed()).toBeCloseTo(1);
  });

  it('leaves a touch screen to its own pinch', () => {
    const { wheels, gesture } = canvas(5);

    gesture('gesturestart', 1);
    gesture('gesturechange', 2);

    expect(wheels).toEqual([]);
  });

  it('zooms when the page under the pointer sent the pinch', () => {
    const { node, zoomed } = canvas();
    const frame = Object.defineProperty(document.createElement('iframe'), 'offsetWidth', { value: 100 });
    const input = { x: 0, y: 0, button: 0, buttons: 0, detail: 0, pointerId: 1, pointerType: 'mouse', shiftKey: false, altKey: false, metaKey: false, ctrlKey: false };

    replayOn(node, frame, { ...input, kind: 'gesturestart', scale: 1 });
    replayOn(node, frame, { ...input, kind: 'gesturechange', scale: 1.4 });

    expect(zoomed()).toBeCloseTo(1.4);
  });
});
