import { CLEAN_SLOT, Composition, SampleShape } from './model';

const FREE_COMPOSITIONS = [Composition.Second, Composition.Third];

export const compositionFor = (slot: number, round: number): Composition => (slot === CLEAN_SLOT ? Composition.First : FREE_COMPOSITIONS[(slot - CLEAN_SLOT - 1 + round) % FREE_COMPOSITIONS.length]);

export const COMPOSITION_TEXT: Record<SampleShape, Record<Composition, string>> = {
  [SampleShape.Dashboard]: {
    [Composition.First]: 'a sidebar with the table first',
    [Composition.Second]: 'a top bar with one large number and a chart',
    [Composition.Third]: 'a board of cards'
  },
  [SampleShape.Page]: {
    [Composition.First]: 'a left aligned hero',
    [Composition.Second]: 'a full-bleed centred hero',
    [Composition.Third]: 'an editorial split, headline beside the cards'
  },
  [SampleShape.App]: {
    [Composition.First]: 'a single list',
    [Composition.Second]: 'two columns of tasks',
    [Composition.Third]: 'one large focus card above the list'
  },
  [SampleShape.Shop]: {
    [Composition.First]: 'a hero above a product grid',
    [Composition.Second]: 'a centred hero above a product strip',
    [Composition.Third]: 'a split, hero beside the products'
  }
};
