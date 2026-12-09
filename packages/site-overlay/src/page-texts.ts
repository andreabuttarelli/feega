import { flat } from '@feega/site-text/flat';
import { SKIPPED_TAGS } from '@feega/site-text/html-texts';

const SHOW_TEXT = 4;
export const HOST_TAG = 'feega-bar';

function counted(node: Text): boolean {
  const parent = node.parentElement;

  return Boolean(parent && !SKIPPED_TAGS.has(parent.tagName.toLowerCase()) && parent.tagName.toLowerCase() !== HOST_TAG && !parent.closest(HOST_TAG) && !parent.closest('svg, code, pre, template, noscript'));
}

export function textNodesOf(document: Document): Text[] {
  const walker = document.createTreeWalker(document.body, SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (flat(text.data) && counted(text)) {
      found.push(text);
    }
  }

  return found;
}

export function wrapped(node: Text): HTMLSpanElement {
  const parent = node.parentElement!;
  if (parent.dataset.feegaSpan) {
    return parent;
  }
  const span = node.ownerDocument.createElement('span');
  span.dataset.feegaSpan = '1';
  parent.replaceChild(span, node);
  span.appendChild(node);

  return span;
}

export type TextRole = { tag: string; section: string | null; button?: boolean };

const SECTION_TAGS: Record<string, string> = { header: 'Header', footer: 'Footer', nav: 'Navigation', aside: 'Sidebar' };
const SECTION_SELECTOR = 'section, header, footer, nav, aside, [data-section]';
const BUTTON_LOOK = /\b(btn|button|cta)\b/i;

function sectionOf(el: Element): string | null {
  const holder = el.closest(SECTION_SELECTOR);
  if (!holder) {
    return null;
  }

  return holder.getAttribute('data-section') || holder.getAttribute('aria-label') || holder.id || holder.classList[0] || SECTION_TAGS[holder.tagName.toLowerCase()] || null;
}

export function roleOf(node: Text): TextRole {
  const el = node.parentElement!;
  const tag = el.dataset.feegaSpan ? el.parentElement!.tagName.toLowerCase() : el.tagName.toLowerCase();
  const holder = el.dataset.feegaSpan ? el.parentElement! : el;
  const button = tag === 'a' && (holder.getAttribute('role') === 'button' || BUTTON_LOOK.test(holder.className));

  return { tag, section: sectionOf(holder), ...(button && { button }) };
}
