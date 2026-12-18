import type { Pick, Rect, Source } from '../messages';
import { isElement, picksAfter, slotOf, type CardPick, type PickMode, type Point } from './flow-picks';

const ROOT_SELECTOR = 'html';

export type PickPorts = {
  at: (card: string, point: Point) => Promise<Pick | null>;
  find: (card: string, selector: string) => Promise<Pick | null>;
  follow: (card: string, slot: string, source: Source | null, index: number) => void;
};

const idOf = (one: CardPick) => `${one.card}|${slotOf(one.pick)}`;

export function flowPicks({ at, find, follow }: PickPorts) {
  let list = $state<CardPick[]>([]);

  function set(next: CardPick[]) {
    const kept = new Set(next.map(idOf));
    const known = new Set(list.map(idOf));
    list.filter((one) => !kept.has(idOf(one))).forEach((one) => follow(one.card, slotOf(one.pick), null, one.pick.instanceIndex));
    next.filter((one) => !known.has(idOf(one))).forEach((one) => follow(one.card, slotOf(one.pick), one.pick.source, one.pick.instanceIndex));
    list = next;
  }

  return {
    get list() {
      return list;
    },

    adopt(next: CardPick[]) {
      set(next);
    },

    async choose(card: string, point: Point, mode: PickMode): Promise<boolean> {
      const found = await at(card, point);
      if (!isElement(found)) {
        return false;
      }
      set(picksAfter(list, { card, pick: found }, mode));

      return true;
    },

    async chooseRoot(card: string): Promise<boolean> {
      const found = await find(card, ROOT_SELECTOR);
      if (!found) {
        return false;
      }
      set([{ card, pick: found }]);

      return true;
    },

    moved(card: string, slot: string, rect: Rect | null) {
      list = list.flatMap((one) => (one.card !== card || slotOf(one.pick) !== slot ? [one] : rect === null ? [] : [{ ...one, pick: { ...one.pick, rect } }]));
    },

    clear(): boolean {
      if (list.length === 0) {
        return false;
      }
      set([]);

      return true;
    }
  };
}
