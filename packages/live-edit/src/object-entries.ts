export type Entry = { key: string; start: number; end: number };

const QUOTES = new Set(['"', "'", '`']);
const OPENERS: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
const CLOSERS = new Set(Object.values(OPENERS));
const IDENTIFIER_KEY = /^[A-Za-z_$][\w$]*$/;
const NUMBER_KEY = /^\d+$/;

function skipString(text: string, from: number): number {
  const quote = text[from];
  let i = from + 1;
  while (i < text.length && text[i] !== quote) {
    i += text[i] === '\\' ? 2 : 1;
  }
  return i;
}

function skipComment(text: string, from: number): number {
  if (text.startsWith('//', from)) {
    const end = text.indexOf('\n', from);
    return end < 0 ? text.length : end;
  }
  if (text.startsWith('/*', from)) {
    const end = text.indexOf('*/', from);
    return end < 0 ? text.length : end + 1;
  }
  return from;
}

export function splitTop(text: string, from: number, to: number): { start: number; end: number }[] {
  const parts: { start: number; end: number }[] = [];
  let depth = 0;
  let start = from;
  for (let i = from; i < to; i++) {
    const ch = text[i];
    if (QUOTES.has(ch)) {
      i = skipString(text, i);
      continue;
    }
    const after = skipComment(text, i);
    if (after !== i) {
      i = after;
      continue;
    }
    if (ch in OPENERS) {
      depth++;
    } else if (CLOSERS.has(ch)) {
      depth--;
    } else if (ch === ',' && depth === 0) {
      parts.push({ start, end: i });
      start = i + 1;
    }
  }
  parts.push({ start, end: to });
  return parts.filter((part) => text.slice(part.start, part.end).trim() !== '');
}

export const closeOf = (text: string, open: number): number => {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const ch = text[i];
    if (QUOTES.has(ch)) {
      i = skipString(text, i);
      continue;
    }
    const after = skipComment(text, i);
    if (after !== i) {
      i = after;
      continue;
    }
    depth += ch in OPENERS ? 1 : CLOSERS.has(ch) ? -1 : 0;
    if (depth === 0) {
      return i;
    }
  }
  return -1;
};

function keyOf(raw: string): string | null {
  const trimmed = raw.trim();
  if (QUOTES.has(trimmed[0]) && trimmed.at(-1) === trimmed[0] && trimmed.length > 1) {
    return trimmed.slice(1, -1);
  }
  return IDENTIFIER_KEY.test(trimmed) || NUMBER_KEY.test(trimmed) ? trimmed : null;
}

export function entriesAt(text: string, open: number): Entry[] | null {
  const close = text[open] === '{' ? closeOf(text, open) : -1;
  if (close < 0) {
    return null;
  }
  return splitTop(text, open + 1, close).flatMap((part) => {
    const colon = firstColon(text, part.start, part.end);
    const key = colon < 0 ? null : keyOf(text.slice(part.start, colon));
    return key === null ? [] : [{ key, start: colon + 1, end: part.end }];
  });
}

function firstColon(text: string, from: number, to: number): number {
  for (let i = from; i < to; i++) {
    if (QUOTES.has(text[i])) {
      i = skipString(text, i);
    } else if (text[i] === ':') {
      return i;
    } else if (text[i] in OPENERS) {
      return -1;
    }
  }
  return -1;
}

export const trimmedStart = (text: string, entry: Entry): number => entry.start + (text.slice(entry.start, entry.end).length - text.slice(entry.start, entry.end).trimStart().length);
