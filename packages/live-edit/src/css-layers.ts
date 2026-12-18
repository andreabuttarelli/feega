import { isBase, rangeOfMedia, type Range } from './breakpoints';
import { declarationsOf } from './scoped-rule';

export type StyleLayer = { property: string; range: Range };

type Block = { head: string; inner: string };

const MEDIA = '@media';
const BORDER_RADIUS = 'border-radius';
const BORDER_CORNER = /^border-\w+-\w+-radius$/;
const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/;

function blocksOf(body: string): Block[] {
  const blocks: Block[] = [];
  let depth = 0;
  let head = '';
  let opened = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '{') {
      depth === 0 && ((opened = i + 1), (head = head.trim()));
      depth++;
      continue;
    }
    if (ch === '}') {
      depth--;
      depth === 0 && (blocks.push({ head, inner: body.slice(opened, i) }), (head = ''));
      continue;
    }
    depth === 0 && (head += ch === ';' ? '' : ch);
  }
  return blocks;
}

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const styled = (selector: string, classes: string[]) =>
  selector
    .split(',')
    .map((part) => part.trim())
    .some((part) => classes.some((name) => new RegExp(`(^|[\\s>+~])\\.${escaped(name)}$`).test(part)));

function collect(body: string, classes: string[], within: Range | null): StyleLayer[] {
  return blocksOf(body).flatMap(({ head, inner }): StyleLayer[] => {
    if (head.startsWith(MEDIA)) {
      const range = rangeOfMedia(head);
      return range && !within ? collect(inner, classes, range) : [];
    }
    if (!within || isBase(within) || !styled(head, classes)) {
      return [];
    }
    return [...declarationsOf(inner).keys()].map((property) => ({ property, range: within }));
  });
}

export const layersOf = (sheet: string, classes: string[]): StyleLayer[] => collect(sheet.match(STYLE_BLOCK)?.[1] ?? sheet, classes, null);

export const matches = (declared: string, property: string): boolean =>
  declared === property || property.startsWith(`${declared}-`) || (declared === BORDER_RADIUS && BORDER_CORNER.test(property));
