export enum TurnVerdict {
  Wait = 'wait',
  End = 'end'
}

export type TurnInput = { text: string; silentMs: number; stableMs: number; command?: boolean; caughtUp?: boolean };

const FINISHED_SILENCE_MS = 1300;
const CONTINUING_SILENCE_MS = 2200;
const COMMAND_SILENCE_MS = 800;
const STABLE_TEXT_MS = 300;
const MIN_WORDS = 2;
const MIN_COMMAND_WORDS = 1;
const STALE_TEXT_SILENCE_MS = 3500;

const ENGLISH_MORE = ['and', 'so', 'then', 'but', 'or', 'um', 'uh', 'like', 'because', 'also', 'plus', 'with', 'to', 'the', 'a', 'an', 'of'];
const ITALIAN_MORE = ['e', 'ed', 'allora', 'poi', 'quindi', 'cioè', 'ehm', 'eh', 'ma', 'o', 'oppure', 'anche', 'che', 'con', 'per', 'di', 'il', 'lo', 'la', 'un', 'una', 'perché', 'tipo', 'dunque'];
const ASKS_FOR_MORE = new Set([...ENGLISH_MORE, ...ITALIAN_MORE]);
const OPEN_ENDING = /[,:;…]$|\.\.\.$/;
const LAST_WORD = /([\p{L}\p{N}']+)[^\p{L}\p{N}]*$/u;

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

function asksForMore(text: string): boolean {
  if (OPEN_ENDING.test(text)) {
    return true;
  }
  const last = LAST_WORD.exec(text)?.[1];

  return last !== undefined && ASKS_FOR_MORE.has(last.toLowerCase());
}

function silenceFor(heard: string, command: boolean): number {
  if (asksForMore(heard)) {
    return CONTINUING_SILENCE_MS;
  }

  return command ? COMMAND_SILENCE_MS : FINISHED_SILENCE_MS;
}

export function turnVerdict({ text, silentMs, stableMs, command = false, caughtUp = true }: TurnInput): TurnVerdict {
  const heard = text.trim();
  const enough = command ? MIN_COMMAND_WORDS : MIN_WORDS;
  if (wordCount(heard) < enough || stableMs < STABLE_TEXT_MS) {
    return TurnVerdict.Wait;
  }
  const spoken = silenceFor(heard, command);
  const needed = caughtUp ? spoken : Math.max(spoken, STALE_TEXT_SILENCE_MS);

  return silentMs >= needed ? TurnVerdict.End : TurnVerdict.Wait;
}
