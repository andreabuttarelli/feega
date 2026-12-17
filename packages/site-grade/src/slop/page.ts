import { analyzeCss, inlineRule, parseRules, type CssFacts, type Rule } from './css';
import { bodyOf, classesOf, parseHtml, textOf, walk, type El } from './html';

export enum BlockKind {
  Heading = 'heading',
  Text = 'text',
  Item = 'item',
  Button = 'button'
}

export type Block = { readonly kind: BlockKind; readonly text: string; readonly el: El };

export type Page = {
  readonly body: El;
  readonly blocks: readonly Block[];
  readonly text: string;
  readonly css: CssFacts;
  readonly classNames: readonly string[];
};

const HEADING = /^h[1-6]$/;
const TEXT_TAGS = new Set(['p', 'blockquote', 'figcaption', 'label', 'td', 'th', 'dt', 'dd', 'summary', 'a', 'small', 'cite']);
const BUTTONISH = /(^|[-_])(btn|button|cta)([-_]|$)/i;
const MIN_TEXT = 2;

const isButton = (el: El) => el.tag === 'button' || el.attrs.role === 'button' || (el.tag === 'a' && classesOf(el).some((c) => BUTTONISH.test(c)));

const kindOf = (el: El): BlockKind | null => {
  if (HEADING.test(el.tag)) {
    return BlockKind.Heading;
  }

  if (isButton(el)) {
    return BlockKind.Button;
  }

  if (el.tag === 'li') {
    return BlockKind.Item;
  }

  return TEXT_TAGS.has(el.tag) ? BlockKind.Text : null;
};

const ownText = (el: El) => el.children.filter((c): c is string => typeof c === 'string').join(' ').replace(/\s+/g, ' ').trim();

export function collect(el: El, out: Block[]): void {
  const kind = kindOf(el);

  if (kind) {
    const text = textOf(el);
    if (text.length >= MIN_TEXT) {
      out.push({ kind, text, el });
    }
  }

  if (kind) {
    return;
  }

  const own = ownText(el);
  if (own.length >= MIN_TEXT) {
    out.push({ kind: BlockKind.Text, text: own, el });
  }

  for (const child of el.children) {
    if (typeof child !== 'string' && child.tag !== 'svg' && child.tag !== 'head') {
      collect(child, out);
    }
  }
}

const EXAMPLE_ATTR = 'data-slop-example';

function pruneExamples(el: El): void {
  for (let i = el.children.length - 1; i >= 0; i--) {
    const child = el.children[i];

    if (typeof child === 'string') {
      continue;
    }

    if (EXAMPLE_ATTR in child.attrs) {
      el.children.splice(i, 1);
    } else {
      pruneExamples(child);
    }
  }
}

export function buildPage(html: string, stylesheets: readonly string[] = []): Page {
  const parsed = parseHtml(html);
  pruneExamples(parsed.root);
  const body = bodyOf(parsed.root);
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

  const rules = [...parsed.styles, ...stylesheets].flatMap(parseRules).concat(inline);

  return { body, blocks, text: blocks.map((b) => b.text).join('\n'), css: analyzeCss(rules), classNames };
}

export const stylesheetHrefsOf = (html: string): string[] => [...parseHtml(html).stylesheetHrefs];
