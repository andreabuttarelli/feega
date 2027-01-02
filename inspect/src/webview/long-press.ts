export const LONG_PRESS_MS = 500;

const SLOP_PX = 10;

export function longPress(root: HTMLElement) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let from = { x: 0, y: 0 };
  let pressed = false;

  const drop = () => clearTimeout(timer);

  const fire = (target: EventTarget, pointerId: number) => {
    pressed = true;
    target.dispatchEvent(Object.assign(new Event('pointercancel', { bubbles: true }), { pointerId }));
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: from.x, clientY: from.y }));
  };

  const down = (event: PointerEvent) => {
    drop();
    pressed = false;
    const target = event.target;
    if (event.pointerType !== 'touch' || !target) {
      return;
    }
    from = { x: event.clientX, y: event.clientY };
    timer = setTimeout(() => fire(target, event.pointerId), LONG_PRESS_MS);
  };

  const move = (event: PointerEvent) => {
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP_PX) {
      drop();
    }
  };

  const click = (event: Event) => {
    if (!pressed) {
      return;
    }
    pressed = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const listeners: [string, EventListener][] = [
    ['pointerdown', down as EventListener],
    ['pointermove', move as EventListener],
    ['pointerup', drop],
    ['pointercancel', drop],
    ['contextmenu', drop],
    ['click', click]
  ];
  listeners.forEach(([type, listener]) => root.addEventListener(type, listener, true));

  return {
    destroy: () => {
      drop();
      listeners.forEach(([type, listener]) => root.removeEventListener(type, listener, true));
    }
  };
}
