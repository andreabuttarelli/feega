import type { Rect, Source } from '../messages';
import { pinSlotOf, reviewIdOf, type ReviewPin } from '../personas/review-pins';

export type Track = (slot: string, source: Source | null) => void;

export function reviewTracking(track: Track) {
  let rects = $state<Record<string, Rect | null>>({});
  let followed = new Map<string, string>();

  return {
    get rects() {
      return rects;
    },
    sync(pins: ReviewPin[]) {
      const wanted = new Map(pins.map((pin) => [pin.id, `${pin.source.file}:${pin.source.line}:${pin.source.col}`]));
      for (const pin of pins) {
        if (followed.get(pin.id) !== wanted.get(pin.id)) {
          track(pinSlotOf(pin.id), pin.source);
        }
      }
      for (const id of followed.keys()) {
        if (!wanted.has(id)) {
          track(pinSlotOf(id), null);
          delete rects[id];
        }
      }
      followed = wanted;
    },
    rect(slot: string, rect: Rect | null): boolean {
      const id = reviewIdOf(slot);
      if (id === null) {
        return false;
      }
      rects[id] = rect;

      return true;
    }
  };
}
