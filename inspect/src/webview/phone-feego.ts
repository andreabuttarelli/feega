import { SHEET_DRAG_PX } from './phone';

export const STRIP_PX = 176;
const TAP_PX = 6;

export enum Height {
  Full = 'full',
  Strip = 'strip'
}

export enum Pull {
  Stay = 'stay',
  Full = 'full',
  Close = 'close'
}

type Viewport = { layout: number; visual: number; offsetTop: number };
type Room = { height: Height; visual: number };

export const keyboardOf = ({ layout, visual, offsetTop }: Viewport) => Math.max(0, layout - visual - offsetTop);

export const sheetPx = ({ height, visual }: Room) => (height === Height.Full ? visual : Math.min(STRIP_PX, visual));

export const heightAfterPull = (height: Height, dy: number) => {
  if (dy > SHEET_DRAG_PX) {
    return Pull.Close;
  }
  if (height === Height.Strip && (dy < -SHEET_DRAG_PX || Math.abs(dy) <= TAP_PX)) {
    return Pull.Full;
  }

  return Pull.Stay;
};
