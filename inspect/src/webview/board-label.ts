type Box = { x: number; y: number; w: number; h: number };

const NAME_BAND_PX = 32;
const NAME_GAP_PX = 8;

const sameRow = (a: Box, b: Box) => b.y - NAME_BAND_PX < a.y + a.h && b.y + b.h > a.y - NAME_BAND_PX;

export function labelRoom(item: Box, all: Box[]): number | null {
  const beside = all.filter((one) => one !== item && one.x > item.x && sameRow(item, one));
  if (beside.length === 0) {
    return null;
  }
  const edge = Math.min(...beside.map((one) => one.x));

  return Math.max(item.w, edge - item.x - NAME_GAP_PX);
}
