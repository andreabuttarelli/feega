import { avatarSeedOf, blankPersona, duplicateOf, type BuyerPersona, type UnreadablePersona } from '../personas/persona';
import { lookBook } from './look-book.svelte';
import type { ReviewNote } from '../personas/reviews';
import type { ReviewPatch } from '../host/reviews-store';

export type PersonasActions = { save: (persona: BuyerPersona) => void; remove: (slug: string) => void; update: (id: string, patch: ReviewPatch) => void; removeNote: (id: string) => void };

const NO_ACTIONS: PersonasActions = { save: () => undefined, remove: () => undefined, update: () => undefined, removeNote: () => undefined };

export function personasView() {
  let personas = $state.raw<BuyerPersona[]>([]);
  let unreadable = $state.raw<UnreadablePersona[]>([]);
  let notes = $state.raw<ReviewNote[]>([]);
  let actions = NO_ACTIONS;

  return {
    get personas() {
      return personas;
    },
    get unreadable() {
      return unreadable;
    },
    get notes() {
      return notes;
    },
    connect: (next: PersonasActions) => (actions = next),
    listed: (list: BuyerPersona[], skipped: UnreadablePersona[] = []) => (lookBook.assignPersonas(list.map(avatarSeedOf)), (unreadable = skipped), (personas = list)),
    noted: (list: ReviewNote[]) => (notes = list),
    save: (persona: BuyerPersona) => actions.save(persona),
    remove: (slug: string) => actions.remove(slug),
    add: () => actions.save(blankPersona(personas)),
    duplicate: (persona: BuyerPersona) => actions.save(duplicateOf(persona, personas)),
    update: (id: string, patch: ReviewPatch) => actions.update(id, patch),
    removeNote: (id: string) => actions.removeNote(id)
  };
}

export const personasShared = personasView();
