export enum Revision {
  Unchanged = 'unchanged',
  Corrected = 'corrected',
  Earlier = 'earlier'
}

export type Sent = { before: string[]; all: string[] };

export type Revised = { kind: Revision.Unchanged } | { kind: Revision.Earlier } | { kind: Revision.Corrected; turn: string };

const WORD_CHARS = /[^\p{L}\p{N}\s']/gu;

const normalWord = (word: string) =>
  word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(WORD_CHARS, '');

export const normalWords = (text: string) => text.split(/\s+/).map(normalWord).filter(Boolean);

const startsWith = (words: string[], prefix: string[]) => prefix.every((word, index) => words[index] === word);

function rawAfter(text: string, count: number): string {
  let seen = 0;
  const kept = text.split(/\s+/).filter((raw) => {
    if (!normalWord(raw)) {
      return seen >= count;
    }
    seen += 1;

    return seen > count;
  });

  return kept.join(' ');
}

export function revisionOf(sent: Sent, now: string): Revised {
  const words = normalWords(now);
  if (startsWith(words, sent.all)) {
    return { kind: Revision.Unchanged };
  }
  if (!startsWith(words, sent.before)) {
    return { kind: Revision.Earlier };
  }

  return { kind: Revision.Corrected, turn: rawAfter(now, sent.before.length) };
}
