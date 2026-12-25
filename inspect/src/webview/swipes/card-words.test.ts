import { expect, it } from 'vitest';
import { CardKind, type DeckCard } from '../../../../packages/swipe-model/src';
import { wordsOf } from './card-words';

it('lists a finding once when two read the same without their cost', () => {
  const preview = { kind: CardKind.Offer, summary: 'Tidy the page', findings: ['Contrast is low, about 2k tokens', 'Contrast is low, about 5k tokens', 'A link is broken'] };
  const card = { kind: CardKind.Offer, title: 'Tidy the page', yesLabel: 'Do it', preview } as unknown as DeckCard;

  expect(wordsOf(card).findings).toEqual(['Contrast is low', 'A link is broken']);
});
