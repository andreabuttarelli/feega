export const BAR_HEIGHT = 52;
export const BAR_GAP = 12;
export const BAR_MARGIN = 20;
export const FADE_HEIGHT = 36;

type Room = { safeBottom: number; keyboard: number };

export const barLift = ({ safeBottom, keyboard }: Room): number => (keyboard > 0 ? keyboard + BAR_GAP : Math.max(safeBottom, BAR_GAP));

export const listInset = (room: Room, above = 0): number => BAR_HEIGHT + barLift(room) + BAR_GAP + FADE_HEIGHT / 2 + above;
