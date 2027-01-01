const QUOTES = new Set(['"', "'"]);
const LEAVES_VALUE = new Set([';', '{', '}']);
const LINE_BREAK = /[\n\r\f]/;
const CLOSING: Record<string, string> = { '(': ')', '[': ']' };
const FETCHES = /(?:url|image|image-set|src|expression)\s*\(|\\/i;

function staysInside(text: string): boolean {
  const open: string[] = [];
  let quote = '';

  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (char === '\\') {
      at++;
      if (at >= text.length) {
        return false;
      }
      continue;
    }

    if (quote) {
      if (LINE_BREAK.test(char)) {
        return false;
      }
      quote = char === quote ? '' : quote;
      continue;
    }

    if (QUOTES.has(char)) {
      quote = char;
      continue;
    }

    if (text.startsWith('/*', at) || LEAVES_VALUE.has(char)) {
      return false;
    }

    if (CLOSING[char]) {
      open.push(CLOSING[char]);
      continue;
    }

    if ((char === ')' || char === ']') && open.pop() !== char) {
      return false;
    }
  }

  return !quote && open.length === 0;
}

export const oneValue = (text: string): string => (staysInside(text) ? text : '');

export const paintValue = (text: string): string => (FETCHES.test(text) ? '' : oneValue(text));
