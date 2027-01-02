import { allLabel, type DeckCard } from '../../../packages/swipe-model/src';
import type { Proposal } from '../transport/types';

const singleLine = (text: string): string =>
  text
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? '';

export const titleOf = (card: DeckCard, proposal?: Proposal): string => proposal?.brief?.asks || card.title;

export const previewOf = (card: DeckCard, proposal?: Proposal): string =>
  singleLine(proposal?.brief?.onYes || proposal?.summary || proposal?.note || card.why);

export const bodyOf = (card: DeckCard, proposal?: Proposal): string => {
  if (proposal?.brief) {
    const { onYes, consequences, details } = proposal.brief;

    return [onYes, consequences, details].map((part) => part.trim()).filter(Boolean).join('\n\n');
  }

  if (proposal?.note) {
    return proposal.note;
  }

  return proposal?.summary || card.why;
};

export const metaOf = (agent: string, card: DeckCard, proposal?: Proposal): string =>
  [agent, proposal?.project || proposal?.route || '', allLabel(card)].filter(Boolean).join(' · ');

export const hasPictures = (proposal?: Proposal): boolean => Boolean(proposal && proposal.note === null);
