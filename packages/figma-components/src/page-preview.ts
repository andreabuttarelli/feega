import { classesOf } from './emit-page';
import { hasStyle, pageCss } from './page-css';
import { PageKind, type PageDoc, type PageNode } from './page-tree';
import { escaped, rendererOf, vectorHtml } from './preview';
import { assetUrl } from './safe';
import type { ProjectToken } from './tokens';
import type { DesignComponent } from './tree';

const PREFIX = 'screen';
const BOXING = `.${PREFIX}, .${PREFIX} *`;

export type ScreenPreview = { html: string; css: string };

export function previewScreen(doc: PageDoc, components: DesignComponent[], tokens: ProjectToken[]): ScreenPreview {
  const classes = classesOf(doc, PREFIX);
  const parts = rendererOf(components, tokens);
  const byId = new Map(components.map((component) => [component.id, component]));

  const classAttr = (node: PageNode) => (hasStyle(node, tokens) ? ` class="${escaped(classes.get(node)!)}"` : '');

  function render(node: PageNode): string {
    if (node.kind === PageKind.Text) {
      return `<${node.tag}${classAttr(node)}>${escaped(node.text ?? '')}</${node.tag}>`;
    }
    if (node.kind === PageKind.Image) {
      const src = assetUrl(node.src ?? '');

      return src ? `<img${classAttr(node)} src="${escaped(src)}" alt="">` : '';
    }
    if (node.kind === PageKind.Vector) {
      return vectorHtml(node.vector!, hasStyle(node, tokens) ? classes.get(node) : undefined);
    }
    if (node.kind === PageKind.Instance) {
      const target = byId.get(node.instance!.componentId);
      const inner = target ? parts.renderComponent(target, { ...node.instance!.props, ...node.instance!.swaps }) : '';

      return hasStyle(node, tokens) ? `<${node.tag}${classAttr(node)}>${inner}</${node.tag}>` : inner;
    }

    return `<${node.tag}${classAttr(node)}>${node.children.map(render).join('')}</${node.tag}>`;
  }

  const html = render(doc.root);

  return { html, css: `${pageCss(doc, classes, tokens, { selector: BOXING })}\n${parts.css()}` };
}
