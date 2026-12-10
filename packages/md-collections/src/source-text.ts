const OPENERS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const QUOTES = new Set(['"', "'", '`']);

export function closeOf(text: string, open: number): number {
  const stack: string[] = [];

  for (let at = open; at < text.length; at += 1) {
    const char = text[at];
    if (QUOTES.has(char)) {
      at = endOfString(text, at);
      continue;
    }
    if (char === '/' && text[at + 1] === '/') {
      at = text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at);
      continue;
    }
    if (char === '/' && text[at + 1] === '*') {
      at = text.indexOf('*/', at) < 0 ? text.length : text.indexOf('*/', at) + 1;
      continue;
    }
    if (OPENERS[char]) {
      stack.push(OPENERS[char]);
      continue;
    }
    if (char === stack[stack.length - 1]) {
      stack.pop();
    }
    if (stack.length === 0) {
      return at;
    }
  }

  return -1;
}

function endOfString(text: string, start: number): number {
  const quote = text[start];

  for (let at = start + 1; at < text.length; at += 1) {
    if (text[at] === '\\') {
      at += 1;
      continue;
    }
    if (text[at] === quote) {
      return at;
    }
  }

  return text.length;
}

export function insideOf(text: string, open: number): string | null {
  const close = closeOf(text, open);

  return close < 0 ? null : text.slice(open + 1, close);
}

export function splitTop(text: string, separator = ','): string[] {
  const parts: string[] = [];
  let from = 0;

  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (QUOTES.has(char)) {
      at = endOfString(text, at);
      continue;
    }
    if (OPENERS[char]) {
      const close = closeOf(text, at);
      at = close < 0 ? text.length : close;
      continue;
    }
    if (char === separator) {
      parts.push(text.slice(from, at));
      from = at + 1;
    }
  }
  parts.push(text.slice(from));

  return parts.map((part) => part.trim()).filter((part) => part !== '');
}

export function propsOf(objectBody: string): [string, string][] {
  return splitTop(objectBody).flatMap((part) => {
    const found = /^(?:"([^"]+)"|'([^']+)'|([A-Za-z_$][\w$]*))\s*:\s*([\s\S]*)$/.exec(part);

    return found ? [[found[1] ?? found[2] ?? found[3], found[4].trim()] as [string, string]] : [];
  });
}

export const stringsOf = (text: string): string[] => [...text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((found) => found[2]);

export function callAfter(text: string, marker: RegExp, from = 0): { open: number; inner: string } | null {
  const found = marker.exec(text.slice(from));
  if (!found) {
    return null;
  }
  const open = from + found.index + found[0].length - 1;
  const inner = insideOf(text, open);

  return inner === null ? null : { open, inner };
}
