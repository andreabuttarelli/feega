import { tick } from 'svelte';

export const ALWAYS_ANSWERS = ['mode-rail', 'toolbar', 'strip'];

const PLACES = ALWAYS_ANSWERS.map((name) => `[data-testid="${name}"]`).join(', ');
const PRESSABLE = 'button, a[href], [role="button"]';
const ONE_CLICK = 1;
const PRESS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];

type Spot = Pick<MouseEvent, 'clientX' | 'clientY'>;

function pressableAt({ clientX, clientY }: Spot): HTMLElement | null {
  const button = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>(PRESSABLE);

  return button?.closest(PLACES) ? button : null;
}

function press(button: HTMLElement, { clientX, clientY }: Spot) {
  const init = { bubbles: true, cancelable: true, composed: true, detail: ONE_CLICK, button: 0, clientX, clientY };
  PRESS.forEach((kind) => button.dispatchEvent(kind.startsWith('pointer') ? new PointerEvent(kind, { ...init, pointerType: 'mouse', pointerId: 1 }) : new MouseEvent(kind, init)));
}

export function clickThrough() {
  const opener = document.activeElement;

  return async (outside: Spot) => {
    await tick();
    const button = pressableAt(outside);
    if (button && button !== opener) {
      press(button, outside);
    }
  };
}
