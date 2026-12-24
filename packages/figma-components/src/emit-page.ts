import { instance as reactInstance } from './emit-react';
import { Framework, attrValue, indent, quoted, vectorLines, type ComponentRef, type Resolve } from './emit-shared';
import { instance as svelteInstance } from './emit-svelte';
import { Styling, utility } from './emit-style';
import { hasStyle, pageCss, safeDecls } from './page-css';
import { PageKind, type PageDoc, type PageNode } from './page-tree';
import { GENERIC_NAME } from './semantics';
import { assetUrl, literal, slug } from './safe';
import { WidthClass } from './screens';
import type { ProjectToken } from './tokens';

type Dialect = {
  classAttr: string;
  evenOdd: string;
  clipPath: string;
  instance: typeof reactInstance;
  boxing: (root: string) => string;
};

const DIALECTS: Record<Framework, Dialect> = {
  [Framework.React]: { classAttr: 'className', evenOdd: 'fillRule', clipPath: 'clipPath', instance: reactInstance, boxing: (root) => `.${root}, .${root} *` },
  [Framework.Svelte]: { classAttr: 'class', evenOdd: 'fill-rule', clipPath: 'clip-path', instance: svelteInstance, boxing: (root) => `.${root}, .${root} :global(*)` }
};

export type Rendered = { markup: string[]; css: string; imports: ComponentRef[]; notes: string[] };

const textExpression = (text: string) => quoted(text)?.slice(1, -1) ?? `{${literal(text)}}`;

export function classesOf(doc: PageDoc, prefix: string): Map<PageNode, string> {
  const taken = new Set([prefix]);
  const classes = new Map<PageNode, string>([[doc.root, prefix]]);
  const visit = (node: PageNode) => {
    for (const child of node.children) {
      const base = `${prefix}__${slug(child.key, 'part')}`;
      let name = base;
      for (let n = 2; taken.has(name); n++) {
        name = `${base}-${n}`;
      }
      taken.add(name);
      classes.set(child, name);
      visit(child);
    }
  };
  visit(doc.root);

  return classes;
}

const MEDIA_PREFIX: Record<string, string> = { [WidthClass.Tablet]: 'max-[1023px]:', [WidthClass.Phone]: 'max-[599px]:' };

function utilities(node: PageNode, tokens: ProjectToken[]): string {
  const base = safeDecls(node.decls, tokens).map((decl) => utility(decl));
  const queried = Object.entries(MEDIA_PREFIX).flatMap(([widthClass, prefix]) => safeDecls(node.media[widthClass as WidthClass] ?? [], tokens).map((decl) => `${prefix}${utility(decl)}`));

  return [...base, ...queried].join(' ');
}

export function renderPage(doc: PageDoc, framework: Framework, resolve: Resolve, tokens: ProjectToken[], prefix: string, styling: Styling = Styling.ScopedCss): Rendered {
  const dialect = DIALECTS[framework];
  const classes = classesOf(doc, prefix);
  const scope = { notes: [] as string[], owner: doc.name, resolve, imports: new Map<string, ComponentRef>() };

  const classNameOf = (node: PageNode) => (styling === Styling.Tailwind ? utilities(node, tokens) : classes.get(node)!);

  const open = (node: PageNode, extra = '') => {
    const named = hasStyle(node, tokens) ? ` ${dialect.classAttr}=${attrValue(classNameOf(node))}` : '';

    return `<${node.tag}${named}${extra}`;
  };

  function render(node: PageNode): string[] {
    if (node.kind === PageKind.Text) {
      const link = node.tag === 'a' ? ' href="#"' : '';

      return [`${open(node, link)}>${textExpression(node.text ?? '')}</${node.tag}>`];
    }
    if (node.kind === PageKind.Image) {
      const src = assetUrl(node.src ?? '');
      const alt = GENERIC_NAME.test(node.name.trim()) ? '""' : attrValue(node.name);

      return src ? [`${open(node)} src=${attrValue(src)} alt=${alt} />`] : [];
    }
    if (node.kind === PageKind.Vector) {
      return vectorLines(node.vector!, dialect, hasStyle(node, tokens) ? classNameOf(node) : undefined);
    }
    if (node.kind === PageKind.Instance) {
      const lines = dialect.instance(node.instance!, scope);
      const wrapped = hasStyle(node, tokens) && lines.length > 0;

      return wrapped ? [`${open(node)}>`, ...indent(lines, 1), `</${node.tag}>`] : lines;
    }
    const type = node.tag === 'button' ? ' type="button"' : '';
    const inner = node.children.flatMap(render);

    return [`${open(node, type)}>`, ...indent(inner, 1), `</${node.tag}>`];
  }

  const markup = render(doc.root);
  const css = styling === Styling.Tailwind ? '' : pageCss(doc, classes, tokens, { selector: dialect.boxing(prefix) });

  return { markup, css, imports: [...scope.imports.values()], notes: scope.notes };
}
