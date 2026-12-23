import { describe, expect, it } from 'vitest';
import { pinching } from './canvas-pinch';
import type { CanvasView } from './canvas-view';

const touch = (pointerId: number, x: number, y: number) => ({ pointerId, pointerType: 'touch', clientX: x, clientY: y });

function setup(start: CanvasView = { scale: 1, x: 0, y: 0 }) {
  const state = { view: start };
  const gesture = pinching({ read: () => state.view, write: (next) => (state.view = next) });

  return { state, gesture };
}

describe('pinching', () => {
  it('does nothing with one finger', () => {
    const { state, gesture } = setup();

    gesture.down(touch(1, 100, 100));
    gesture.move(touch(1, 140, 100));

    expect(state.view).toEqual({ scale: 1, x: 0, y: 0 });
    expect(gesture.active()).toBe(false);
  });

  it('zooms and pans with two fingers', () => {
    const { state, gesture } = setup();

    gesture.down(touch(1, 100, 100));
    gesture.down(touch(2, 200, 100));
    gesture.move(touch(1, 50, 100));
    gesture.move(touch(2, 250, 100));

    expect(gesture.active()).toBe(true);
    expect(state.view.scale).toBe(2);
  });

  it('measures from the view when the second finger landed, not from the first move', () => {
    const { state, gesture } = setup({ scale: 0.5, x: 10, y: 10 });

    gesture.down(touch(1, 100, 100));
    gesture.down(touch(2, 200, 100));
    gesture.move(touch(2, 300, 100));

    expect(state.view.scale).toBe(1);
  });

  it('ends when a finger lifts and lets the one left pan again', () => {
    const { gesture } = setup();

    gesture.down(touch(1, 100, 100));
    gesture.down(touch(2, 200, 100));
    gesture.up(touch(2, 200, 100));

    expect(gesture.active()).toBe(false);
  });

  it('ignores a mouse', () => {
    const { gesture } = setup();

    gesture.down({ pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 });
    gesture.down({ pointerId: 2, pointerType: 'mouse', clientX: 9, clientY: 9 });

    expect(gesture.active()).toBe(false);
  });

  it('starts again from the new view for a second pinch', () => {
    const { state, gesture } = setup();

    gesture.down(touch(1, 100, 100));
    gesture.down(touch(2, 200, 100));
    gesture.move(touch(2, 300, 100));
    gesture.up(touch(1, 100, 100));
    gesture.up(touch(2, 300, 100));
    gesture.down(touch(3, 100, 100));
    gesture.down(touch(4, 200, 100));
    gesture.move(touch(4, 300, 100));

    expect(state.view.scale).toBe(4);
  });
});
