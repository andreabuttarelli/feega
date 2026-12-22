export type MarkNode = string | { tag: string; attributes: Record<string, string>; children: MarkNode[] };

export type MarkPicture = { nodes: MarkNode[]; css: string; vars: string };

export const IN_PAGE_ATTR = 'data-in-page';

const INHERITED = ['color', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'line-height', 'text-align', 'white-space'];
const VAR_NAME = /var\((--[\w-]+)/g;
const SCOPED_SHEET = 'style[id^="svelte-"]';

const attributesOf = (element: Element): Record<string, string> => Object.fromEntries([...element.attributes].filter(({ name }) => name !== IN_PAGE_ATTR).map(({ name, value }) => [name, value]));

const isDrawn = (node: Node) => node instanceof Element || node.nodeType === Node.TEXT_NODE;

function nodeOf(node: Node): MarkNode {
  if (!(node instanceof Element)) {
    return node.textContent ?? '';
  }

  return { tag: node.localName, attributes: attributesOf(node), children: [...node.childNodes].filter(isDrawn).map(nodeOf) };
}

function cssOf(node: Element): string {
  const classes = new Set([node, ...node.querySelectorAll('*')].flatMap((one) => [...one.classList]));

  return [...document.querySelectorAll(SCOPED_SHEET)].filter((sheet) => classes.has(sheet.id)).map((sheet) => sheet.textContent).join('\n');
}

function varsOf(node: Element, css: string): string {
  const own = getComputedStyle(node);
  const around = getComputedStyle(node.parentElement ?? node);
  const names = new Set([...css.matchAll(VAR_NAME)].map((found) => found[1]));
  const set = [...names].map((name) => [name, own.getPropertyValue(name)]).filter(([, value]) => value !== '');

  return [...set, ...INHERITED.map((name) => [name, around.getPropertyValue(name)])].map(([name, value]) => `${name}:${value}`).join(';');
}

export function pictureOf(node: Element, place: string): MarkPicture {
  const css = cssOf(node);
  const root = nodeOf(node) as Exclude<MarkNode, string>;

  return { nodes: [{ ...root, attributes: { ...root.attributes, style: place } }], css, vars: varsOf(node, css) };
}
