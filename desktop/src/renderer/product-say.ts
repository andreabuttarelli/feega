import { Moment, Wait, chosenLook, type State } from '../../../packages/home-ui/src/new-project/machine';
import { SLOTS, Source } from '../../../packages/home-ui/src/new-project/model';
import { FIGMA_LINK, PENPOT_LINK } from '../../../inspect/src/webview/home/intent';

export enum Order {
  More = 'more',
  Pick = 'pick',
  Choose = 'choose',
  Change = 'change',
  Request = 'request',
  Hold = 'hold',
  Design = 'design',
  Source = 'source',
  NeedLink = 'need-link',
  Options = 'options'
}

export type Said = { order: Order.More } | { order: Order.Pick; slot: number } | { order: Order.Choose } | { order: Order.Change; slot: number; words: string } | { order: Order.Request; text: string } | { order: Order.Hold; text: string }
  | { order: Order.Design; source: Source.Figma | Source.Penpot; link: string; text: string }
  | { order: Order.Source; source: Source.Figma | Source.Penpot }
  | { order: Order.NeedLink; source: Source.Figma | Source.Penpot }
  | { order: Order.Options };

const MORE = /^(?:(?:two|2)\s+more|more|show\s+(?:me\s+)?more|altri(?:\s+due)?|ancora|altre)\b/i;
const CHOOSE = /^(?:this\s+one|use\s+(?:this|it)|questo|questa|usa\s+(?:questo|questa)|ok(?:ay)?|va\s+bene|perfetto)\b/i;
const ORDINALS: Array<[RegExp, number]> = [
  [/\b(?:first|primo|prima|1st)\b/i, 0],
  [/\b(?:second|secondo|seconda|2nd)\b/i, 1],
  [/\b(?:third|terzo|terza|3rd)\b/i, 2]
];
const PICK_WORDS = /\b(?:one|look|quello|quella|il|la)\b/i;
const MAX_PICK_WORDS = 4;
const OPTIONS = /^options?$/i;
const TOOLS: [RegExp, Source.Figma | Source.Penpot][] = [
  [/^figma$/i, Source.Figma],
  [/^penpot$/i, Source.Penpot]
];
const LINKS: [RegExp, Source.Figma | Source.Penpot][] = [
  [FIGMA_LINK, Source.Figma],
  [PENPOT_LINK, Source.Penpot]
];

const readySlot = (state: State, wanted: number) => state.columns[wanted]?.wait === Wait.Ready;

const inView = (state: State): number | null => {
  if (state.picked !== null && chosenLook(state)) {
    return state.picked;
  }

  return SLOTS.find((slot) => readySlot(state, slot)) ?? null;
};

const ordinal = (text: string): number | null => ORDINALS.find(([pattern]) => pattern.test(text))?.[1] ?? null;

const designIn = (text: string): Said | null => {
  for (const [pattern, source] of LINKS) {
    const link = pattern.exec(text)?.[0];
    if (link) {
      return { order: Order.Design, source, link, text: text.replace(link, '').replace(/\s+/g, ' ').trim() };
    }
  }

  return null;
};

const askedOf = (state: State, text: string): Said => {
  const design = designIn(text);
  if (design) {
    return design;
  }
  const tool = TOOLS.find(([pattern]) => pattern.test(text));
  if (tool) {
    return { order: Order.Source, source: tool[1] };
  }
  if (OPTIONS.test(text)) {
    return { order: Order.Options };
  }

  return state.source === Source.NewLook ? { order: Order.Request, text } : { order: Order.NeedLink, source: state.source };
};

export const saidOf = (state: State, raw: string): Said => {
  const text = raw.trim();
  if (state.moment === Moment.Building) {
    return { order: Order.Hold, text };
  }
  if (state.moment === Moment.Ask) {
    return askedOf(state, text);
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
