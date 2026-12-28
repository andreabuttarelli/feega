const DROPPED = new Set(['script', 'foreignobject', 'image', 'iframe', 'object', 'embed', 'animate', 'animatetransform', 'animatemotion', 'set', 'video', 'audio', 'link', 'meta']);
const UNWRAPPED = new Set(['a']);
const LINKING = new Set(['href', 'xlink:href']);
const OUTSIDE_URL = /url\(\s*(['"]?)(?!#)[^)]*\)/gi;
const IMPORT = /@import[^;]*;?/gi;
const HANDLER = /^on/i;
const MAX_WIDTH = /max-width:[^;]*;?/i;
const EXPRESSION = /expression\s*\(|javascript:/gi;

export const NODE = 'g.node[data-id]';

export const cleanCss = (css: string): string => css.replace(IMPORT, '').replace(OUTSIDE_URL, 'none').replace(EXPRESSION, '');

function cleanAttributes(element: Element) {
  for (const { name, value } of [...element.attributes]) {
    const lower = name.toLowerCase();
    if (HANDLER.test(lower) || lower === 'src' || (LINKING.has(lower) && !value.trim().startsWith('#'))) {
      element.removeAttribute(name);
      continue;
    }
    if (lower === 'style') {
      element.setAttribute(name, cleanCss(value));
    }
  }
}

function cleanTree(root: Element) {
  for (const element of [...root.querySelectorAll('*')]) {
    const tag = element.tagName.toLowerCase();
    if (DROPPED.has(tag)) {
      element.remove();
      continue;
    }
    if (UNWRAPPED.has(tag)) {
      element.replaceWith(...element.childNodes);
      continue;
    }
    cleanAttributes(element);
    if (tag === 'style') {
      element.textContent = cleanCss(element.textContent ?? '');
    }
  }
  cleanAttributes(root);
}

function atNaturalSize(root: Element) {
  const width = root.getAttribute('viewBox')?.split(/[\s,]+/)[2];
  if (width && Number.isFinite(Number(width))) {
    root.setAttribute('style', `${(root.getAttribute('style') ?? '').replace(MAX_WIDTH, '')};max-width:none`);
    root.setAttribute('width', width);
  }
}

export function cleanSvg(svg: string): string | null {
  const holder = document.createElement('template');
  holder.innerHTML = svg;
  const root = holder.content.querySelector('svg');
  if (!root) {
    return null;
  }
  cleanTree(root);
  atNaturalSize(root);

  return root.outerHTML;
}

export type DrawnNode = { id: string; label: string };

export function labelOf(node: Element): string {
  const lines = [...node.querySelectorAll('tspan')].map((line) => line.textContent ?? '');
  const text = lines.length ? lines.join(' ') : (node.textContent ?? '');

  return text.replace(/\s+/g, ' ').trim();
}

export const nodesOf = (root: ParentNode): DrawnNode[] => [...root.querySelectorAll<SVGGElement>(NODE)].map((node) => ({ id: node.dataset.id!, label: labelOf(node) }));
