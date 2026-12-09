type Member = { key: string; start: number; end: number; isString: boolean; isObject: boolean };

const WHITESPACE = /\s/;
const QUOTE = '"';

function skipSpace(text: string, from: number): number {
  let at = from;
  while (at < text.length && WHITESPACE.test(text[at])) {
    at += 1;
  }

  return at;
}

function stringEnd(text: string, from: number): number {
  let at = from + 1;
  while (at < text.length && text[at] !== QUOTE) {
    at += text[at] === '\\' ? 2 : 1;
  }

  return at + 1;
}

function valueEnd(text: string, from: number): number {
  if (text[from] === QUOTE) {
    return stringEnd(text, from);
  }
  if (text[from] === '{' || text[from] === '[') {
    let depth = 0;
    let at = from;
    while (at < text.length) {
      if (text[at] === QUOTE) {
        at = stringEnd(text, at);
        continue;
      }
      depth += text[at] === '{' || text[at] === '[' ? 1 : text[at] === '}' || text[at] === ']' ? -1 : 0;
      at += 1;
      if (depth === 0) {
        return at;
      }
    }

    return at;
  }
  let at = from;
  while (at < text.length && !/[,}\]\s]/.test(text[at])) {
    at += 1;
  }

  return at;
}

function membersOf(text: string, open: number): Member[] {
  const out: Member[] = [];
  let at = skipSpace(text, open + 1);
  while (at < text.length && text[at] === QUOTE) {
    const keyEnd = stringEnd(text, at);
    const key = JSON.parse(text.slice(at, keyEnd)) as string;
    const start = skipSpace(text, skipSpace(text, keyEnd) + 1);
    const end = valueEnd(text, start);
    out.push({ key, start, end, isString: text[start] === QUOTE, isObject: text[start] === '{' });
    at = skipSpace(text, end);
    at = text[at] === ',' ? skipSpace(text, at + 1) : at;
  }

  return out;
}

export type Span = { start: number; end: number };

function find(text: string, open: number, key: string): Span | null {
  for (const member of membersOf(text, open)) {
    if (member.key === key && member.isString) {
      return { start: member.start, end: member.end };
    }
    if (member.isObject && key.startsWith(`${member.key}.`)) {
      const inside = find(text, member.start, key.slice(member.key.length + 1));
      if (inside) {
        return inside;
      }
    }
  }

  return null;
}

function rootOf(text: string): number {
  const at = skipSpace(text, 0);

  return text[at] === '{' ? at : -1;
}

export function spanOf(text: string, key: string): Span | null {
  const root = rootOf(text);

  return root < 0 ? null : find(text, root, key);
}

export function valueOf(text: string, key: string): string | null {
  const span = spanOf(text, key);

  return span ? (JSON.parse(text.slice(span.start, span.end)) as string) : null;
}

export function setValue(text: string, key: string, value: string): string | null {
  const span = spanOf(text, key);

  return span ? text.slice(0, span.start) + JSON.stringify(value) + text.slice(span.end) : null;
}

export type Entry = { key: string; value: string; start: number; end: number };

function collect(text: string, open: number, prefix: string, out: Entry[]) {
  for (const member of membersOf(text, open)) {
    const key = prefix ? `${prefix}.${member.key}` : member.key;
    if (member.isString) {
      out.push({ key, value: JSON.parse(text.slice(member.start, member.end)), start: member.start, end: member.end });
    } else if (member.isObject) {
      collect(text, member.start, key, out);
    }
  }
}

export function entriesOf(text: string): Entry[] {
  const root = rootOf(text);
  const out: Entry[] = [];
  if (root >= 0) {
    try {
      collect(text, root, '', out);
    } catch {
      return [];
    }
  }

  return out;
}
