import { analyzeCss, inlineRule, parseRules, type Rule } from './slop/css';
import { classesOf, walk, type El } from './slop/html';
import { collect, type Block, type Page } from './slop/page';

const SKIPPED_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta']);
const MAX_ELEMENTS = 20000;

function toEl(node: Element, parent: El | null, budget: { left: number }): El | null {
  const tag = node.tagName.toLowerCase();

  if (SKIPPED_TAGS.has(tag) || budget.left <= 0) {
    return null;
  }

  budget.left -= 1;

  const attrs: Record<string, string> = {};
  for (const attr of Array.from(node.attributes)) {
    attrs[attr.name] = attr.value;
  }

  const el: El = { tag, attrs, children: [], parent };

  if (tag === 'svg') {
    return el;
  }

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      el.children.push(child.textContent ?? '');
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) {
      continue;
    }

    const built = toEl(child as Element, el, budget);
    if (built) {
      el.children.push(built);
    }
  }

  return el;
}

export type SheetText = { readonly text: string; readonly blockedHrefs: readonly string[] };

export function readSheets(doc: Document): SheetText {
  const chunks: string[] = [];
  const blockedHrefs: string[] = [];

  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      chunks.push(Array.from(sheet.cssRules, (r) => r.cssText).join('\n'));
    } catch {
      if (sheet.href) {
        blockedHrefs.push(sheet.href);
      }
    }
  }

  return { text: chunks.join('\n'), blockedHrefs };
}

export function pageFromDom(doc: Document, extraCss: readonly string[]): Page {
  const budget = { left: MAX_ELEMENTS };
  const body = toEl(doc.body, null, budget) as El;
  const blocks: Block[] = [];
  collect(body, blocks);

  const inline: Rule[] = [];
  const classNames: string[] = [];

  for (const el of walk(body)) {
    if (el.attrs.style) {
      inline.push(inlineRule(el.attrs.style));
    }
    classNames.push(...classesOf(el));
  }

  const sheets = readSheets(doc);
  const rules = [sheets.text, ...extraCss].flatMap(parseRules).concat(inline);

  return { body, blocks, text: blocks.map((b) => b.text).join('\n'), css: analyzeCss(rules), classNames };
}
