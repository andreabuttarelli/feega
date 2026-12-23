import { SHEET_DRAG_PX } from './phone';

export const LOW_SHEET_PX = 560;

export enum Height {
  Low = 'low',
  Tall = 'tall'
}

export enum Pull {
  Stay = 'stay',
  Tall = 'tall',
  Low = 'low',
  Close = 'close'
}

type Viewport = { layout: number; visual: number; offsetTop: number };
type Room = { height: Height; visual: number; top: number };

export const keyboardOf = ({ layout, visual, offsetTop }: Viewport) => Math.max(0, layout - visual - offsetTop);

export const sheetPx = ({ height, visual, top }: Room) => {
  const room = Math.max(0, visual - top);

  return height === Height.Tall ? room : Math.min(LOW_SHEET_PX, room);
};

export const heightAfterPull = (height: Height, dy: number) => {
  if (dy < -SHEET_DRAG_PX && height === Height.Low) {
    return Pull.Tall;
  }
  if (dy > SHEET_DRAG_PX) {
    return height === Height.Tall ? Pull.Low : Pull.Close;
  }

  return Pull.Stay;
};
