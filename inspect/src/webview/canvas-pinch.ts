import { pinchView, type CanvasView, type Fingers, type Point } from './canvas-view';

type Touch = { pointerId: number; pointerType: string; clientX: number; clientY: number };

type Ports = { read: () => CanvasView; write: (view: CanvasView) => void };

const TOUCH = 'touch';
const FINGERS = 2;

export function pinching({ read, write }: Ports) {
  const down = new Map<number, Point>();
  let from: Fingers | null = null;
  let held: CanvasView | null = null;

  const pair = (): Fingers | null => {
    const [first, second] = [...down.values()];

    return second ? [first, second] : null;
  };

  const begin = () => {
    from = pair();
    held = from ? read() : null;
  };

  return {
    active: () => from !== null,

    down(e: Touch) {
      if (e.pointerType !== TOUCH) {
        return;
      }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      down.size === FINGERS && begin();
    },

    move(e: Touch) {
      if (!down.has(e.pointerId)) {
        return;
      }
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = pair();
      from && held && now && write(pinchView(held, from, now));
    },

    up(e: Touch) {
      down.delete(e.pointerId);
      from = null;
      held = null;
      down.size === FINGERS && begin();
    }
  };
}
