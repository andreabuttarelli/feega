export enum PasteKind {
  Text = 'text',
  Code = 'code'
}

export type Pasted = { text: string };

export type Summary = { first: string; lines: number; kind: PasteKind };

export const PASTE_MIN_LINES = 10;
export const PASTE_MIN_CHARS = 800;
export const PASTE_MAX_CHARS = 100_000;
export const PASTE_MAX_COUNT = 8;
export const PASTE_NAME = 'Pasted text';

const FIRST_LINE_MAX = 60;
const CODE_SHARE = 0.4;
const OPEN = '<<<pasted-text';
const CLOSE = '<<<end-pasted-text>>>';
const MARKER_START = /<<<(?=(?:end-)?pasted-text)/g;
const ESCAPED_START = /<<\u200b<(?=(?:end-)?pasted-text)/g;
const BLOCK = /<<<pasted-text lines=\d+ kind=(?:text|code)>>>\n([\s\S]*?)\n<<<end-pasted-text>>>/g;
const CODE_LINE = /[{};]\s*$|=>|^\s*(?:import|export|const|let|var|function|class|def|return|if|for|while|#include|\$ |npm |git |<\/?[a-zA-Z!])|^\s*[.#]?[\w-]+\s*\{|^\s*[\w.-]+\s*[:=]\s*\S/;

const linesOf = (text: string): string[] => text.split('\n');

export const wantsAttachment = (text: string): boolean => text.length >= PASTE_MIN_CHARS || linesOf(text).length >= PASTE_MIN_LINES;

const kindOf = (lines: string[]): PasteKind => {
  const filled = lines.filter((line) => line.trim() !== '');
  const code = filled.filter((line) => CODE_LINE.test(line));

  return filled.length > 0 && code.length / filled.length >= CODE_SHARE ? PasteKind.Code : PasteKind.Text;
};

const cut = (line: string): string => (line.length > FIRST_LINE_MAX ? `${line.slice(0, FIRST_LINE_MAX).trimEnd()}…` : line);

export function summaryOf(text: string): Summary {
  const lines = linesOf(text);
  const first = lines.find((line) => line.trim() !== '') ?? '';

  return { first: cut(first.trim()), lines: lines.length, kind: kindOf(lines) };
}

const shielded = (text: string): string => text.replace(MARKER_START, '<<\u200b<');

const unshielded = (text: string): string => text.replace(ESCAPED_START, '<<<');

const blockOf = ({ text }: Pasted): string => {
  const { lines, kind } = summaryOf(text);

  return `${OPEN} lines=${lines} kind=${kind}>>>\n${shielded(text)}\n${CLOSE}`;
};

export const composed = (question: string, pasted: Pasted[]): string => [question, ...pasted.map(blockOf)].filter((part) => part !== '').join('\n\n');

export function parsed(sent: string): { words: string; pasted: Pasted[] } {
  const pasted = [...sent.matchAll(BLOCK)].map((match) => ({ text: unshielded(match[1]) }));

  return { words: sent.replace(BLOCK, '').trim(), pasted };
}

export function plainOf(sent: string): string {
  const { words, pasted } = parsed(sent);

  return words || (pasted.length ? PASTE_NAME : sent);
}

export const hasPasted = (sent: string): boolean => sent.includes(OPEN);

export type Admission = { held: Pasted[]; refusal: string | null };

export function admitPaste(held: Pasted[], text: string): Admission {
  if (text.length > PASTE_MAX_CHARS) {
    return { held, refusal: `That text is ${text.length.toLocaleString('en-US')} characters. Pasted text can be up to ${PASTE_MAX_CHARS.toLocaleString('en-US')}. Attach it as a file instead.` };
  }
  if (held.length >= PASTE_MAX_COUNT) {
    return { held, refusal: `A message takes up to ${PASTE_MAX_COUNT} pasted texts.` };
  }

  return { held: [...held, { text }], refusal: null };
}
