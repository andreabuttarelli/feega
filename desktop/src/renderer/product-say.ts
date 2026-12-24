import { Moment, Wait, chosenLook, type State } from '../../../packages/home-ui/src/new-project/machine';
import { SLOTS } from '../../../packages/home-ui/src/new-project/model';

export enum Order {
  More = 'more',
  Pick = 'pick',
  Choose = 'choose',
  Change = 'change',
  Request = 'request',
  Hold = 'hold'
}

export type Said = { order: Order.More } | { order: Order.Pick; slot: number } | { order: Order.Choose } | { order: Order.Change; slot: number; words: string } | { order: Order.Request; text: string } | { order: Order.Hold; text: string };

const MORE = /^(?:(?:two|2)\s+more|more|show\s+(?:me\s+)?more|altri(?:\s+due)?|ancora|altre)\b/i;
const CHOOSE = /^(?:this\s+one|use\s+(?:this|it)|questo|questa|usa\s+(?:questo|questa)|ok(?:ay)?|va\s+bene|perfetto)\b/i;
const ORDINALS: Array<[RegExp, number]> = [
  [/\b(?:first|primo|prima|1st)\b/i, 0],
  [/\b(?:second|secondo|seconda|2nd)\b/i, 1],
  [/\b(?:third|terzo|terza|3rd)\b/i, 2]
];
const PICK_WORDS = /\b(?:one|look|quello|quella|il|la)\b/i;
const MAX_PICK_WORDS = 4;

const readySlot = (state: State, wanted: number) => state.columns[wanted]?.wait === Wait.Ready;

const inView = (state: State): number | null => {
  if (state.picked !== null && chosenLook(state)) {
    return state.picked;
  }

  return SLOTS.find((slot) => readySlot(state, slot)) ?? null;
};

const ordinal = (text: string): number | null => ORDINALS.find(([pattern]) => pattern.test(text))?.[1] ?? null;

export const saidOf = (state: State, raw: string): Said => {
  const text = raw.trim();
  if (state.moment === Moment.Building) {
    return { order: Order.Hold, text };
  }
  if (state.moment === Moment.Ask) {
    return { order: Order.Request, text };
  }
  if (MORE.test(text)) {
    return { order: Order.More };
  }
  if (CHOOSE.test(text)) {
    return { order: Order.Choose };
  }
  const slot = ordinal(text);
  if (slot !== null && readySlot(state, slot) && text.split(/\s+/).length <= MAX_PICK_WORDS && PICK_WORDS.test(text)) {
    return { order: Order.Pick, slot };
  }
  const target = inView(state);

  return target === null ? { order: Order.Hold, text } : { order: Order.Change, slot: target, words: text };
};
