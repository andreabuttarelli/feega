import { isPinch } from './pinch';

export type PageInput = {
  kind: string;
  x: number;
  y: number;
  button: number;
  buttons: number;
  detail: number;
  pointerId: number;
  pointerType: string;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  deltaX?: number;
  deltaY?: number;
  deltaMode?: number;
  scale?: number;
};

export enum ScrollPhase {
  Start = 'scrollstart',
  End = 'scrollend'
}

export enum Crossing {
  Enter = 'mouseenter',
  Leave = 'mouseleave'
}

export const isCrossing = (kind: string): kind is Crossing => kind === Crossing.Enter || kind === Crossing.Leave;

export enum Wheel {
  Blocking = 'blocking',
  Passive = 'passive'
}

const POINTER_DOWN = 'pointerdown';
const WHEEL = 'wheel';
const WHOLE_PIXEL_KINDS = ['click', 'dblclick', 'contextmenu'];
const ROUNDING_PX = 0.001;
const SCROLL_CODES = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Space'];

type Box = { left: number; top: number; width: number };

export function clientPoint(input: Pick<PageInput, 'kind' | 'x' | 'y'>, box: Box, frameWidth: number): { clientX: number; clientY: number } {
  const scale = box.width / frameWidth;
  const at = { clientX: box.left + input.x * scale, clientY: box.top + input.y * scale };

  return WHOLE_PIXEL_KINDS.includes(input.kind) ? { clientX: Math.floor(at.clientX + ROUNDING_PX), clientY: Math.floor(at.clientY + ROUNDING_PX) } : at;
}

function eventOf(input: PageInput, at: { clientX: number; clientY: number }): Event {
  const { kind, x, y, ...facts } = input;
  const init = { ...facts, ...at, bubbles: true, cancelable: true, composed: true };
  if (kind === WHEEL) {
    return new WheelEvent(kind, init);
  }
  if (isPinch(kind)) {
    return Object.assign(new Event(kind, init), { scale: input.scale, ...at });
  }

  return kind.startsWith('pointer') ? new PointerEvent(kind, init) : new MouseEvent(kind, init);
}

export function replayOn(hit: HTMLElement, frame: HTMLIFrameElement, input: PageInput) {
  const at = clientPoint(input, frame.getBoundingClientRect(), frame.offsetWidth);
  const going = hit.dispatchEvent(eventOf(input, at));
  if (input.kind === POINTER_DOWN && going) {
    hit.focus({ preventScroll: true });
  }
}

export const isScrollKey = (e: KeyboardEvent): boolean => SCROLL_CODES.includes(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey;
