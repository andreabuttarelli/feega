export const BOX_TAGS: [pattern: RegExp, tag: string][] = [
  [/^(button|btn|cta[ -]?button)\b/i, 'button'],
  [/^(nav|navbar|navigation)\b/i, 'nav'],
  [/^(header|top[ -]?bar|app[ -]?bar)\b/i, 'header'],
  [/^footer\b/i, 'footer'],
  [/^(aside|sidebar)\b/i, 'aside'],
  [/^form\b/i, 'form'],
  [/^(list|links|menu)\b/i, 'ul'],
  [/^(card|article|post)\b/i, 'article'],
  [/^link\b/i, 'a'],
  [/^(hero|section|features?|pricing|testimonials?|faq|plans?|cta|intro|about|contact)\b/i, 'section']
];

export const HEADING_NAME = /^(heading|title|h[1-6])\b/i;

export const NUMERIC_TEXT = /^[\s$€£¥]*\d/;

export const GENERIC_NAME = /^(frame|group|rectangle|vector|container|ellipse|line|layer|auto layout)\s*\d*$/i;

export const MIN_HEADING_PX = 24;

export const MAX_HEADING_LEVEL = 4;

export const PAGE_LANDMARKS = new Set(['header', 'footer', 'nav']);

export const INLINE_PARENTS = new Set(['button', 'a', 'li']);

export const TEXT_IN: Record<string, string> = { nav: 'a' };

export const LIST_TAG = 'ul';

export const ITEM_TAG = 'li';

export const boxTagOf = (name: string): string => BOX_TAGS.find(([pattern]) => pattern.test(name.trim()))?.[1] ?? 'div';

export function textTagOf(parentTag: string): string {
  if (TEXT_IN[parentTag]) {
    return TEXT_IN[parentTag];
  }

  return INLINE_PARENTS.has(parentTag) ? 'span' : 'p';
}

export const looksLikeHeading = (name: string, text: string, size: number): boolean => !NUMERIC_TEXT.test(text) && (HEADING_NAME.test(name.trim()) || size >= MIN_HEADING_PX);

export function levelsOf(sizes: number[]): number[] {
  const distinct = [...new Set(sizes)].sort((a, b) => b - a);
  let first = true;

  return sizes.map((size) => {
    const rank = distinct.indexOf(size);
    if (rank === 0 && first) {
      first = false;

      return 1;
    }

    return Math.min(Math.max(rank + 1, 2), MAX_HEADING_LEVEL);
  });
}
