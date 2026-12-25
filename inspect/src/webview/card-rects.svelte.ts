import type { Rect } from '../messages';
import type { MarkTarget } from './in-page';

export type Followed = { card: string; slot: string; target: MarkTarget };

type Track = (card: string, slot: string, target: MarkTarget | null) => void;

export function cardRects(track: Track) {
  const rects = $state<Record<string, Rect | null>>({});
  const followed = new Map<string, { card: string; slot: string; target: string }>();
  const idOf = (card: string, slot: string) => `${card}|${slot}`;

  function leave(id: string) {
    const { card, slot } = followed.get(id)!;
    followed.delete(id);
    delete rects[id];
    track(card, slot, null);
  }

  return {
    of: (kind: string, card: string, slot: string): Rect | null | undefined => rects[idOf(card, `${kind}|${slot}`)],

    follow(kind: string, marks: Followed[]) {
      const wanted = marks.map((mark) => ({ ...mark, slot: `${kind}|${mark.slot}` }));
      for (const { card, slot, target } of wanted) {
        const id = idOf(card, slot);
        const text = JSON.stringify(target);
        if (followed.get(id)?.target === text) {
          continue;
        }
        followed.set(id, { card, slot, target: text });
        track(card, slot, target);
      }
      const kept = new Set(wanted.map(({ card, slot }) => idOf(card, slot)));
      [...followed].filter(([id, { slot }]) => slot.startsWith(`${kind}|`) && !kept.has(id)).forEach(([id]) => leave(id));
    },

    moved(card: string, slot: string, rect: Rect | null) {
      const id = idOf(card, slot);
      if (followed.has(id)) {
        rects[id] = rect;
      }
    }
  };
}

export type CardRects = ReturnType<typeof cardRects>;
