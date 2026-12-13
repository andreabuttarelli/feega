export type Prop = { key: string; start: number; end: number; valueStart: number; valueEnd: number };

export type Literal = { open: number; close: number; props: Prop[] };

const QUOTES = new Set(['"', "'", '`']);
const OPENERS = '([{';
const CLOSERS = ')]}';
const IDENT = /^[A-Za-z_$][\w$]*$/;
const INDENT = /^[ \t]*/;

export function skipString(text: string, from: number): number {
  const quote = text[from];
  let at = from + 1;
  while (at < text.length && text[at] !== quote) {
    at += text[at] === '\\' ? 2 : 1;
  }

  return at + 1;
}

function skipComment(text: string, from: number): number {
  if (text.startsWith('//', from)) {
    const end = text.indexOf('\n', from);

    return end === -1 ? text.length : end;
  }
  const end = text.indexOf('*/', from + 2);

  return end === -1 ? text.length : end + 2;
}

const isComment = (text: string, at: number) => text[at] === '/' && (text[at + 1] === '/' || text[at + 1] === '*');

export function closeOf(text: string, open: number): number {
  let depth = 0;
  let at = open;
  while (at < text.length) {
    if (QUOTES.has(text[at])) {
      at = skipString(text, at);
      continue;
    }
    if (isComment(text, at)) {
      at = skipComment(text, at);
      continue;
    }
    depth += OPENERS.includes(text[at]) ? 1 : CLOSERS.includes(text[at]) ? -1 : 0;
    if (depth === 0) {
      return at;
    }
    at += 1;
  }

  return -1;
}

const COMMENTS = /\/\*[\s\S]*?\*\/|\/\/.*$/gm;

function keyOf(raw: string): string | null {
  const word = raw.replace(COMMENTS, '').trim();
  if (IDENT.test(word)) {
    return word;
  }

  return /^(['"])[^'"]*\1$/.test(word) ? word.slice(1, -1) : null;
}

export function literalAt(text: string, open: number): Literal | null {
  const close = closeOf(text, open);
  if (close === -1 || text[open] !== '{') {
    return null;
  }
  const props: Prop[] = [];
  let at = open + 1;
  let start = at;
  let depth = 0;
  let colon = -1;
  const push = (end: number) => {
    const key = colon === -1 ? null : keyOf(text.slice(start, colon));
    if (key === null) {
      return;
    }
    const segment = text.slice(start, end);
    const after = text.slice(colon + 1, end);
    const first = start + segment.length - segment.trimStart().length;
    const last = start + segment.trimEnd().length;
    props.push({ key, start: first, end: last, valueStart: colon + 1 + after.length - after.trimStart().length, valueEnd: last });
  };
  while (at < close) {
    if (QUOTES.has(text[at])) {
      at = skipString(text, at);
      continue;
    }
    if (isComment(text, at)) {
      at = skipComment(text, at);
      continue;
    }
    const char = text[at];
    depth += OPENERS.includes(char) ? 1 : CLOSERS.includes(char) ? -1 : 0;
    if (depth === 0 && char === ':' && colon === -1) {
      colon = at;
    }
    if (depth === 0 && char === ',') {
      push(at);
      start = at + 1;
      colon = -1;
    }
    at += 1;
  }
  push(close);

  return { open, close, props };
}

export const propOf = (literal: Literal, key: string): Prop | undefined => literal.props.find((prop) => prop.key === key);

export const rawOf = (text: string, prop: Prop): string => text.slice(prop.valueStart, prop.valueEnd);

export function stringOf(raw: string): string | null {
  const word = raw.trim();
  const quote = word[0];
  if (word.length < 2 || !QUOTES.has(quote) || word[word.length - 1] !== quote) {
    return null;
  }
  const body = word.slice(1, -1);
  if (quote === '`' && body.includes('${')) {
    return null;
  }
  if (body.includes(quote) && !body.includes(`\\${quote}`)) {
    return null;
  }

  return body.replace(/\\(.)/g, (_, char: string) => (char === 'n' ? '\n' : char));
}

export function quoted(value: string, quote: string): string {
  const escaped = value.replace(/\\/g, '\\\\').split(quote).join(`\\${quote}`);

  return `${quote}${quote === '`' ? escaped.replace(/\$\{/g, '\\${') : escaped}${quote}`;
}

export function quoteOf(text: string): string {
  const single = (text.match(/'/g) ?? []).length;
  const double = (text.match(/"/g) ?? []).length;

  return double > single ? '"' : "'";
}

export const indentOf = (text: string, at: number): string => text.slice(text.lastIndexOf('\n', at - 1) + 1).match(INDENT)![0];

export function unitOf(text: string): string {
  const found = text.match(/^( +|\t)\S/m);

  return found ? found[1] : '  ';
}

export function withProp(text: string, literal: Literal, source: string, unit: string): string {
  const body = text.slice(literal.open + 1, literal.close);
  if (!body.includes('\n')) {
    const filled = body.trim() ? `${body.replace(/\s+$/, '')}, ${source} ` : ` ${source} `;

    return text.slice(0, literal.open + 1) + filled + text.slice(literal.close);
  }
  const last = literal.props[literal.props.length - 1];
  if (!last) {
    return text.slice(0, literal.open + 1) + `\n${indentOf(text, literal.open) + unit}${source}` + text.slice(literal.open + 1);
  }
  const indent = indentOf(text, last.start);
  const tail = text.slice(last.end, literal.close);
  const trailing = tail.trimStart().startsWith(',');
  if (!trailing) {
    return text.slice(0, last.end) + `,\n${indent}${source}` + text.slice(last.end);
  }
  const at = last.end + tail.indexOf(',') + 1;

  return text.slice(0, at) + `\n${indent}${source},` + text.slice(at);
}

export function withoutProp(text: string, literal: Literal, prop: Prop): string {
  if (literal.props.length === 1) {
    const body = text.slice(literal.open + 1, literal.close);
    const empty = body.includes('\n') ? `\n${indentOf(text, literal.close)}` : '';

    return text.slice(0, literal.open + 1) + empty + text.slice(literal.close);
  }
  const index = literal.props.indexOf(prop);
  const after = text.slice(prop.end, literal.close);
  const comma = after.trimStart().startsWith(',') ? prop.end + after.indexOf(',') + 1 : -1;
  const lineStart = text.lastIndexOf('\n', prop.start) + 1;
  const ownLine = !text.slice(lineStart, prop.start).trim();
  if (comma !== -1) {
    const rest = text.slice(comma);
    const end = ownLine && !rest.split('\n')[0].trim() ? comma + rest.indexOf('\n') + 1 : comma;

    return text.slice(0, ownLine ? lineStart : prop.start) + text.slice(end);
  }
  const before = literal.props[index - 1];
  if (!before) {
    return text.slice(0, ownLine ? lineStart : prop.start) + text.slice(ownLine ? text.indexOf('\n', prop.end) + 1 : prop.end);
  }
  const gap = text.slice(before.end, prop.start);
  const from = before.end + gap.indexOf(',');

  return text.slice(0, from) + text.slice(prop.end);
}
