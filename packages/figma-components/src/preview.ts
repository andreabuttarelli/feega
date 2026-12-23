import { classValue, dataAttrs, shapeLines, stylesOf, type Styles } from './emit-shared';
import { scopedCss, Styling } from './emit-style';
import { planOf, type Plan, type PlanNode } from './plan';
import type { ProjectToken } from './tokens';
import { ENABLED_STATES } from './states';
import { NodeKind, PropKind, type DesignComponent, type VectorNode } from './tree';

export type VariantPreview = { label: string; html: string };

export type ComponentPreview = { css: string; variants: VariantPreview[]; states: string[] };

export type Values = Record<string, string | boolean>;

const STATE_KEY = 'state';
const LABEL_SEPARATOR = ' / ';
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };

export const escaped = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

const classAttr = (name: string | undefined) => (name ? ` class="${escaped(name)}"` : '');

export function vectorHtml(node: VectorNode, name: string | undefined): string {
  const paths = shapeLines(node, { classAttr: 'class', evenOdd: 'fill-rule', clipPath: 'clip-path' }).join('').replaceAll(' />', '></path>');

  return `<svg${classAttr(name)} width="${node.width}" height="${node.height}" viewBox="0 0 ${node.width} ${node.height}" overflow="visible" aria-hidden="true">${paths}</svg>`;
}

export function rendererOf(components: DesignComponent[], tokens: ProjectToken[]) {
  const byId = new Map(components.map((candidate) => [candidate.id, candidate]));
  const planned = new Map<string, { plan: Plan; styles: Styles }>();
  const shown: string[] = [];

  const planFor = (target: DesignComponent) => {
    const known = planned.get(target.id);
    if (known) {
      return known;
    }
    const plan = planOf(target, tokens);
    const made = { plan, styles: stylesOf(plan, Styling.ScopedCss) };
    planned.set(target.id, made);

    return made;
  };

  function renderComponent(target: DesignComponent, given: Values): string {
    const { plan, styles } = planFor(target);
    if (!shown.includes(target.id)) {
      shown.push(target.id);
    }
    const values: Values = { ...Object.fromEntries(plan.props.filter((prop) => prop.kind !== PropKind.Swap).map((prop) => [prop.key, prop.fallback])), ...given };

    return renderNode(plan.root, plan, styles, values, true);
  }

  function renderNode({ node, path, children }: PlanNode, plan: Plan, styles: Styles, values: Values, root: boolean): string {
    if (node.shownBy && values[node.shownBy] === false) {
      return '';
    }
    const name = classValue(styles, path);
    if (node.kind === NodeKind.Slot) {
      const swapped = typeof values[node.prop] === 'string' ? byId.get(values[node.prop] as string) : undefined;

      return swapped ? renderComponent(swapped, {}) : '';
    }
    if (node.kind === NodeKind.Vector) {
      return vectorHtml(node, name);
    }
    if (node.kind === NodeKind.Instance) {
      const target = byId.get(node.componentId);

      return target ? renderComponent(target, { ...node.props, ...node.swaps }) : '';
    }
    if (node.kind === NodeKind.Text) {
      const bound = node.textBy ? values[node.textBy] : undefined;

      return `<span${classAttr(name)}>${escaped(typeof bound === 'string' ? bound : node.text)}</span>`;
    }
    const tag = root ? plan.tag : 'div';
    const data = root ? dataAttrs(plan).map(({ name: attr, key }) => ` ${attr}="${escaped(String(values[key]))}"`).join('') : '';

    const image = node.imageBy && typeof values[node.imageBy] === 'string' ? ` style="background-image: url(&quot;${escaped(String(values[node.imageBy]))}&quot;)"` : '';

    return `<${tag}${classAttr(name)}${image}${data}>${children.map((child) => renderNode(child, plan, styles, values, false)).join('')}</${tag}>`;
  }

  return { planFor, renderComponent, css: () => shown.map((id) => scopedCss(planned.get(id)!.plan)).join('\n') };
}

export function previewOf(component: DesignComponent, components: DesignComponent[], tokens: ProjectToken[]): ComponentPreview {
  const { planFor, renderComponent, css } = rendererOf(components, tokens);
  const { plan } = planFor(component);
  const combos = new Map<string, Values>();
  for (const variant of component.variants) {
    const values = Object.fromEntries(plan.axes.map((axis) => [axis.key, variant.values[axis.key] ?? String(axis.fallback)]));
    combos.set(JSON.stringify(values), values);
  }
  const variants = [...combos.values()].map((values) => ({ label: plan.axes.map((axis) => values[axis.key]).join(LABEL_SEPARATOR) || component.name, html: renderComponent(component, values) }));
  const stateAxis = component.props.find((prop) => prop.key === STATE_KEY && prop.kind === PropKind.Variant);

  return {
    css: css(),
    variants,
    states: (stateAxis?.options ?? []).filter((option) => !ENABLED_STATES.has(option))
  };
}
