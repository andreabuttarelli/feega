import type { Pick } from '../messages';
import { sourceText } from './page-bridge';

export type TextSession = { frame: string | null };

export enum TextFate {
  Write,
  Moved
}

export const textSessionIn = (frame: string | null): TextSession => ({ frame });

export const textFateOf = (session: TextSession | null, frameNow: string | null): TextFate => (session === null || session.frame === frameNow ? TextFate.Write : TextFate.Moved);

export const pickOfText = (pick: Pick | null, source: string): Pick | null => (pick && sourceText(pick.source) === source ? pick : null);

export const TEXT_MOVED_NOTICE = 'Not saved: the selection moved to another view while you typed';
