import { flat } from '@feega/site-text/flat';

const SKIPPED = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'TEMPLATE', 'CODE', 'PRE', 'SVG', 'TITLE']);
export const HOST_TAG = 'feega-bar';

function visible(node: Text): boolean {
  const parent = node.parentElement;

  return Boolean(parent && !SKIPPED.has(parent.tagName.toUpperCase()) && parent.tagName.toLowerCase() !== HOST_TAG && !parent.closest(HOST_TAG) && parent.getClientRects().length > 0);
}

export function textNodesOf(document: Document): Text[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (flat(text.data) && visible(text)) {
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

export function draftText(span: HTMLElement, text: string): void {
  span.textContent = text;
}
