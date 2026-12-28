export const EDGE_PX = 24;
export const SWIPE_PX = 60;
const MOSTLY_SIDEWAYS = 1.5;

export type Swipe = { startX: number; dx: number; dy: number };

export const isEdgeBack = ({ startX, dx, dy }: Swipe): boolean => startX <= EDGE_PX && dx > SWIPE_PX && dx > Math.abs(dy) * MOSTLY_SIDEWAYS;
