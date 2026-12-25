import { wheelDeltaOf } from './canvas-view';

export type Pinch = Event & { scale: number; clientX: number; clientY: number };

const START = 'gesturestart';
const CHANGE = 'gesturechange';

export const isPinch = (kind: string): boolean => kind.startsWith('gesture');

export function pinchAsWheel(win: Window, touchPoints: number): () => void {
  if (touchPoints > 0) {
    return () => {};
  }
  let last = 1;

  const start = (event: Event) => {
    event.preventDefault();
    last = 1;
  };

  const change = (event: Event) => {
    const { scale, clientX, clientY, target } = event as Pinch;
    event.preventDefault();
    const deltaY = wheelDeltaOf(scale / last);
    last = scale;
    target?.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX, clientY, ctrlKey: true, bubbles: true, cancelable: true, composed: true }));
  };

  win.addEventListener(START, start);
  win.addEventListener(CHANGE, change);

  return () => {
    win.removeEventListener(START, start);
    win.removeEventListener(CHANGE, change);
  };
}
