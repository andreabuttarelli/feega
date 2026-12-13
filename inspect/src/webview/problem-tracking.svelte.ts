import type { Rect } from '../messages';
import { problemIdOf, problemSlotOf, type ProblemPin } from './problem-pins';
import type { Track } from './review-tracking.svelte';

export function problemTracking(track: Track) {
  let rects = $state<Record<string, Rect | null>>({});
  let followed = new Map<string, string>();

  return {
    get rects() {
      return rects;
    },
    sync(pins: ProblemPin[]) {
      const wanted = new Map(pins.map((pin) => [pin.id, `${pin.source.file}:${pin.source.line}:${pin.source.col}`]));
      for (const pin of pins) {
        if (followed.get(pin.id) !== wanted.get(pin.id)) {
          track(problemSlotOf(pin.id), pin.source);
        }
      }
      for (const id of followed.keys()) {
        if (!wanted.has(id)) {
          track(problemSlotOf(id), null);
          delete rects[id];
        }
      }
      followed = wanted;
    },
    rect(slot: string, rect: Rect | null): boolean {
      const id = problemIdOf(slot);
      if (id === null) {
        return false;
      }
      rects[id] = rect;

      return true;
    }
  };
}
