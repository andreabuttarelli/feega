import { parse } from 'parse5';
import { flat } from './flat';

type Node = { nodeName: string; value?: string; childNodes?: Node[]; content?: Node };

const TEXT_NODE = '#text';
const SKIPPED = new Set(['script', 'style', 'noscript', 'textarea', 'template', 'code', 'pre', 'svg', 'title', 'head']);

function collect(node: Node, found: string[]): void {
  if (node.nodeName === TEXT_NODE) {
    const text = flat(node.value ?? '');
    text && found.push(text);

    return;
  }
  if (SKIPPED.has(node.nodeName)) {
    return;
  }
  node.childNodes?.forEach((child) => collect(child, found));
}

export function textsOfHtml(html: string): string[] {
  const found: string[] = [];
  collect(parse(html) as unknown as Node, found);

  return found;
}
