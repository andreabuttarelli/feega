import { ItemKind, type Item } from '../host/ai/transcript';

const TAIL_CHARS = 8_000;
const ROW_CHARS = 60;
const SPARE_TAILS = 2;

export type Shown = (item: Item) => boolean;

const weightOf = (item: Item): number => ROW_CHARS + ('text' in item ? item.text.length : 0);

function startFor(items: Item[], end: number, shown: Shown, room: number): number {
  let left = room;
  let at = end;

  while (at > 0 && left > 0) {
    at -= 1;
    left -= shown(items[at]) ? weightOf(items[at]) : 0;
  }

  return at;
}

export function tailFrom(items: Item[], from: number, shown: Shown): number {
  const start = startFor(items, items.length, shown, TAIL_CHARS);
  const loose = startFor(items, items.length, shown, TAIL_CHARS * SPARE_TAILS);

  return from > start || from < loose ? start : from;
}

export const earlierFrom = (items: Item[], from: number, shown: Shown): number => startFor(items, from, shown, TAIL_CHARS);

export const isShown = (rules: { thoughts: boolean; plans: boolean; tools: boolean }): Shown => (item) => {
  if ('imported' in item) {
    return false;
  }
  if (item.kind === ItemKind.Thought) {
    return rules.thoughts;
  }
  if (item.kind === ItemKind.Plan) {
    return rules.plans;
  }

  return item.kind !== ItemKind.Tool || rules.tools || Boolean(item.tool.images?.length);
};

type Scroller = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;

export const placeOf = (box: Scroller): number => Math.min(0, box.scrollTop + box.clientHeight - box.scrollHeight);

export const topFor = (box: Scroller, place: number): number => (place > 0 ? place : box.scrollHeight - box.clientHeight + place);
