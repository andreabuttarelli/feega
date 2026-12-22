import type { Pick, Source } from '../messages';

export type TextSession = { frame: string | null };

export enum TextFate {
  Write,
  Moved
}

export const textSessionIn = (frame: string | null): TextSession => ({ frame });

export const textFateOf = (session: TextSession | null, frameNow: string | null): TextFate => (session === null || session.frame === frameNow ? TextFate.Write : TextFate.Moved);

const sameSource = (a: Source, b: Source): boolean => a.file === b.file && a.line === b.line && a.col === b.col;

export const pickOfText = (pick: Pick | null, source: Source): Pick | null => (pick && sameSource(pick.source, source) ? pick : null);

export const TEXT_MOVED_NOTICE = 'Not saved: the selection moved to another view while you typed';
