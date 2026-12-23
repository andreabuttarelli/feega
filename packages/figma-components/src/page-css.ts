import type { PageDoc, PageNode } from './page-tree';
import { cssProperty, cssValue } from './safe';
import { WidthClass } from './screens';
import { resolveValue, type ProjectToken } from './tokens';
import type { Decl } from './tree';

type Rule = { selector: string; decls: [string, string][] };

const INDENT = '  ';

const MEDIA: Record<WidthClass, string | null> = { [WidthClass.Desktop]: null, [WidthClass.Tablet]: '(max-width: 1023px)', [WidthClass.Phone]: '(max-width: 599px)' };

const MEDIA_ORDER = [WidthClass.Tablet, WidthClass.Phone];

export function safeDecls(decls: Decl[], tokens: ProjectToken[]): [string, string][] {
  return decls.flatMap(([property, value]) => {
    const name = cssProperty(property);
    const safe = cssValue(resolveValue(value, tokens));

    return name && safe ? [[name, safe] as [string, string]] : [];
  });
}

const block = ({ selector, decls }: Rule, depth: number) => {
  const pad = INDENT.repeat(depth);

  return `${pad}${selector} {\n${decls.map(([property, value]) => `${pad}${INDENT}${property}: ${value};`).join('\n')}\n${pad}}`;
};

function walk(node: PageNode, visit: (node: PageNode) => void) {
  visit(node);
  node.children.forEach((child) => walk(child, visit));
}

export type Boxing = { selector: string };

export function pageCss(doc: PageDoc, classes: Map<PageNode, string>, tokens: ProjectToken[], boxing: Boxing): string {
  const base: Rule[] = [{ selector: boxing.selector, decls: [['box-sizing', 'border-box']] }];
  const media = new Map<WidthClass, Rule[]>();

  walk(doc.root, (node) => {
    const selector = `.${classes.get(node)}`;
    const own = safeDecls(node.decls, tokens);
    own.length > 0 && base.push({ selector, decls: own });
    for (const widthClass of MEDIA_ORDER) {
      const changed = safeDecls(node.media[widthClass] ?? [], tokens);
      changed.length > 0 && media.set(widthClass, [...(media.get(widthClass) ?? []), { selector, decls: changed }]);
    }
  });
  const queries = MEDIA_ORDER.filter((widthClass) => media.has(widthClass)).map((widthClass) => `@media ${MEDIA[widthClass]} {\n${media.get(widthClass)!.map((rule) => block(rule, 1)).join('\n\n')}\n}`);

  return `${[...base.map((rule) => block(rule, 0)), ...queries].join('\n\n')}\n`;
}

export const hasStyle = (node: PageNode, tokens: ProjectToken[]) => safeDecls(node.decls, tokens).length > 0 || MEDIA_ORDER.some((widthClass) => safeDecls(node.media[widthClass] ?? [], tokens).length > 0);
