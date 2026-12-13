import type { Source } from '../messages';
import { ReviewStatus, type ReviewNote } from './reviews';

export type ReviewPin = { id: string; persona: string; source: Source; stack: number; maybeFixed: boolean };

const SLOT_PREFIX = 'review:';
const SOURCE = /^(.+?):(\d+)(?::(\d+))?$/;
const NO_COLUMN = 0;

export const pinSlotOf = (id: string) => `${SLOT_PREFIX}${id}`;

export const reviewIdOf = (slot: string): string | null => (slot.startsWith(SLOT_PREFIX) ? slot.slice(SLOT_PREFIX.length) : null);

export function sourceOf(text: string | undefined): Source | null {
  const found = text?.match(SOURCE);

  return found ? { file: found[1], line: Number(found[2]), col: found[3] ? Number(found[3]) : NO_COLUMN } : null;
}

export function pinsOnRoute(notes: ReviewNote[], route: string): ReviewPin[] {
  const onElement = new Map<string, number>();

  return notes.flatMap((note) => {
    const source = sourceOf(note.source);
    if (note.route !== route || note.status === ReviewStatus.Resolved || !source) {
      return [];
    }
    const key = `${source.file}:${source.line}`;
    const stack = onElement.get(key) ?? 0;
    onElement.set(key, stack + 1);

    return [{ id: note.id, persona: note.persona, source, stack, maybeFixed: note.status === ReviewStatus.MaybeFixed }];
  });
}
