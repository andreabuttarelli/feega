import { ToHost } from '../messages';
import type { CarryView } from '../host/carry-session';

export enum CarryPlace {
  Hidden = 'hidden',
  Sheet = 'sheet',
  Note = 'note'
}

const TITLE_ASK = 'keep a copy';
const TITLE_OFFER = 'carry on';
const TITLE_CLASH = 'a file';

export const asksSheet = (view: CarryView): boolean => Boolean(view.ask || view.offer || (view.brought && view.brought.clashes.length > 0));

const asksNote = (view: CarryView): boolean => Boolean((view.brought && view.brought.clashes.length === 0) || view.notice);

export function carryPlaceOf(view: CarryView | null, busy: boolean): CarryPlace {
  if (!view || busy) {
    return CarryPlace.Hidden;
  }
  if (asksSheet(view)) {
    return CarryPlace.Sheet;
  }

  return asksNote(view) ? CarryPlace.Note : CarryPlace.Hidden;
}

export function carryTitle(view: CarryView): string {
  if (view.brought) {
    return `${view.brought.clashes[0]?.name ?? TITLE_CLASH} changed in both places`;
  }

  return view.offer ? TITLE_OFFER : TITLE_ASK;
}

export function notNowOf(view: CarryView): { kind: ToHost.CarryLater } | { kind: ToHost.CarryDismiss } {
  return view.offer ? { kind: ToHost.CarryLater } : { kind: ToHost.CarryDismiss };
}
