import { openTagEnd } from './class-patch';

export type ElementRange = { tag: string; start: number; openEnd: number; end: number; closeStart: number };

const TAG_NAME = /^<([a-zA-Z][\w.:-]*)/;
const COMMENT_OPEN = '<!--';

export function elementRange(text: string, start: number): ElementRange | null {
  const tag = text.slice(start).match(TAG_NAME)?.[1];
  const openEnd = tag ? openTagEnd(text, start) : -1;
  if (!tag || openEnd < 0) {
    return null;
  }
  if (text[openEnd - 1] === '/') {
    return { tag, start, openEnd, end: openEnd + 1, closeStart: openEnd + 1 };
  }
  const nesting = new RegExp(`<!--[\\s\\S]*?-->|<${tag}(?=[\\s/>])|</${tag}>`, 'g');
  nesting.lastIndex = openEnd + 1;
  let depth = 1;
  for (let found = nesting.exec(text); found; found = nesting.exec(text)) {
    if (found[0].startsWith(COMMENT_OPEN)) {
      continue;
    }
    if (found[0].startsWith('</')) {
      depth -= 1;
    } else {
      const nestedEnd = openTagEnd(text, found.index);
      const selfClosing = nestedEnd > 0 && text[nestedEnd - 1] === '/';
      nesting.lastIndex = selfClosing ? nestedEnd + 1 : nesting.lastIndex;
      depth += selfClosing ? 0 : 1;
    }
    if (depth === 0) {
      return { tag, start, openEnd, end: found.index + found[0].length, closeStart: found.index };
    }
  }
  return null;
}
