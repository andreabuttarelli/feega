type Member = { key: string; at: number; start: number; end: number; isString: boolean; isObject: boolean };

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
    const keyAt = at;
    const keyEnd = stringEnd(text, at);
    const key = JSON.parse(text.slice(at, keyEnd)) as string;
    const start = skipSpace(text, skipSpace(text, keyEnd) + 1);
    const end = valueEnd(text, start);
    out.push({ key, at: keyAt, start, end, isString: text[start] === QUOTE, isObject: text[start] === '{' });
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

const DEFAULT_UNIT = '  ';
const NEWLINE = '\n';

function unitOf(text: string): string {
  return /\n([ \t]+)"/.exec(text)?.[1] ?? DEFAULT_UNIT;
}

function lineIndent(text: string, at: number): string {
  const lineStart = text.lastIndexOf(NEWLINE, at - 1) + 1;

  return /^[ \t]*/.exec(text.slice(lineStart, at))![0];
}

function memberText(path: string[], value: string, indent: string, unit: string, nest: boolean): string {
  const [head, ...rest] = nest ? path : [path.join('.')];
  if (!rest.length) {
    return `${JSON.stringify(head)}: ${JSON.stringify(value)}`;
  }

  return `${JSON.stringify(head)}: {${NEWLINE}${indent}${unit}${memberText(rest, value, indent + unit, unit, nest)}${NEWLINE}${indent}}`;
}

export const isNested = (text: string): boolean => /:\s*\{/.test(text.slice(text.indexOf('{') + 1));

function insertAt(text: string, open: number, key: string, value: string, nest: boolean): string | null {
  const members = membersOf(text, open);
  for (const member of members) {
    if (member.isObject && key.startsWith(`${member.key}.`)) {
      const inside = insertAt(text, member.start, key.slice(member.key.length + 1), value, nest);
      if (inside) {
        return inside;
      }
    }
  }
  const unit = unitOf(text);
  const last = members.at(-1);
  const close = valueEnd(text, open) - 1;
  const path = key.split('.');
  if (!last) {
    const indent = lineIndent(text, open) + unit;
    const body = memberText(path, value, indent, unit, nest);

    return `${text.slice(0, open + 1)}${NEWLINE}${indent}${body}${NEWLINE}${lineIndent(text, open)}${text.slice(close)}`;
  }
  const multiline = text.slice(open + 1, last.at).includes(NEWLINE);
  const indent = multiline ? lineIndent(text, last.at) : '';
  const body = memberText(path, value, indent, unit, nest);

  return `${text.slice(0, last.end)},${multiline ? NEWLINE + indent : ' '}${body}${text.slice(last.end)}`;
}

export function insertValue(text: string, key: string, value: string, nest = isNested(text)): string | null {
  const root = rootOf(text);
  if (root < 0) {
    return null;
  }

  return insertAt(text, root, key, value, nest);
}
