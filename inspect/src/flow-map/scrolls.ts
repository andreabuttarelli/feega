export type Spot = { y: number; h: number };

export const ROOM = 24;

const byTop = (a: Spot, b: Spot) => a.y - b.y;

const clamp = (top: number, pageHeight: number, viewport: number) => Math.max(0, Math.min(top, Math.max(0, pageHeight - viewport)));

export function planScrolls(spots: Spot[], viewport: number, pageHeight: number): number[] {
  const tops: number[] = [];
  let limit = -Infinity;

  for (const spot of [...spots].sort(byTop)) {
    if (spot.y + spot.h > limit) {
      const fitsAtTop = tops.length === 0 && spot.y + spot.h + ROOM <= viewport;
      const top = fitsAtTop ? 0 : spot.h + 2 * ROOM >= viewport ? Math.max(0, spot.y - ROOM) : clamp(spot.y - ROOM, pageHeight, viewport);
      tops.push(top);
      limit = top + viewport - ROOM;
    }
  }

  return tops;
}
