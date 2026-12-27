import { INTERRUPTED_LINE } from '../host/ai/agent-session';

export enum LineTone {
  Info = 'info',
  Failure = 'failure'
}

const INFO_LINES = new Set([INTERRUPTED_LINE]);

export const toneOf = (text: string): LineTone => (INFO_LINES.has(text) ? LineTone.Info : LineTone.Failure);

const SHORT_MAX = 140;
const FIRST_SENTENCE = /^(.+?[.!?])(?:\s+|$)([\s\S]*)$/;

export type ErrorView = { short: string; details: string | null };

export function errorView(text: string): ErrorView {
  const lines = text.trim().split('\n');
  const head = lines[0];
  const rest = lines.slice(1).join('\n').trim();
  const sentence = head.match(FIRST_SENTENCE);
  const first = sentence ? sentence[1] : head;
  const more = [sentence ? sentence[2] : '', rest].filter((part) => part !== '').join('\n');
  if (first.length > SHORT_MAX) {
    return { short: `${first.slice(0, SHORT_MAX)}…`, details: text.trim() };
  }

  return { short: first, details: more === '' ? null : more };
}
