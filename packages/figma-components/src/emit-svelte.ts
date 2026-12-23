import { attrValue, classValue, dataAttrs, defaultOf, indent, quoted, stylesOf, swapPropsOf, unionOf, valuePropsOf, vectorLines, propsFor, type Emit, type ComponentRef, type Resolve, type Styles } from './emit-shared';
import type { Styling } from './emit-style';
import type { Plan, PlanNode } from './plan';
import { literal } from './safe';
import { NodeKind, PropKind, type InstanceNode } from './tree';

export type InstanceScope = { notes: string[]; owner: string; resolve: Resolve; imports: Map<string, ComponentRef> };

type Scope = InstanceScope & { plan: Plan; styles: Styles };

const textExpression = (text: string) => quoted(text)?.slice(1, -1) ?? `{${literal(text)}}`;

function attribute(key: string, value: string | boolean): string {
  if (typeof value === 'boolean') {
    return `${key}={${value}}`;
  }

  return quoted(value) ? `${key}=${quoted(value)}` : `${key}={${literal(value)}}`;
}

function wrap(lines: string[], shownBy: string | undefined): string[] {
  return shownBy ? [`{#if ${shownBy}}`, ...indent(lines, 1), '{/if}'] : lines;
}

export function instance(node: InstanceNode, scope: InstanceScope): string[] {
  const target = scope.resolve(node.componentId);
  if (!target) {
    scope.notes.push(`${scope.owner}: "${node.name}" left out, its component was not imported`);

    return [];
  }
  scope.imports.set(target.path, target);
  const swaps = Object.entries(node.swaps).flatMap(([key, id]) => {
    const swapped = scope.resolve(id);
    if (swapped) {
      scope.imports.set(swapped.path, swapped);
    }

    return swapped ? [[`{#snippet ${key}()}`, `  <${swapped.name} />`, '{/snippet}']] : [];
  });
  const open = [target.name, ...propsFor(target, node.props, scope.notes).map(({ key, value }) => attribute(key, value))].join(' ');
  if (swaps.length === 0) {
    return [`<${open} />`];
  }

  return [`<${open}>`, ...indent(swaps.flat(), 1), `</${target.name}>`];
}

function render(planNode: PlanNode, scope: Scope, root = false): string[] {
  const { node } = planNode;
  const className = classValue(scope.styles, planNode.path);
  const classAttr = className ? ` class=${attrValue(className)}` : '';
  if (node.kind === NodeKind.Slot) {
    return wrap([`{@render ${node.prop}?.()}`], node.shownBy);
  }
  if (node.kind === NodeKind.Vector) {
    return wrap(vectorLines(node, { classAttr: 'class', evenOdd: 'fill-rule', clipPath: 'clip-path' }, className), node.shownBy);
  }
  if (node.kind === NodeKind.Instance) {
    return wrap(instance(node, scope), node.shownBy);
  }
  if (node.kind === NodeKind.Text) {
    const content = node.textBy ? `{${node.textBy}}` : textExpression(node.text);

    return wrap([`<span${classAttr}>${content}</span>`], node.shownBy);
  }
  const tag = root ? scope.plan.tag : 'div';
  const extra = root ? [...dataAttrs(scope.plan).map(({ name, key }) => ` ${name}={${key}}`), ' {...rest}'].join('') : '';
  const inner = planNode.children.flatMap((child) => render(child, scope));

  const image = node.kind === NodeKind.Box && node.imageBy ? ` style:background-image="url({${node.imageBy}})"` : '';

  return wrap([`<${tag}${classAttr}${image}${extra}>`, ...indent(inner, 1), `</${tag}>`], node.shownBy);
}

function script(plan: Plan, imports: ComponentRef[]): string[] {
  const element = plan.tag === 'button' ? 'HTMLButtonAttributes' : 'HTMLAttributes<HTMLDivElement>';
  const fields = plan.props.map((prop) => `${prop.key}?: ${{ [PropKind.Variant]: unionOf(prop), [PropKind.Boolean]: 'boolean', [PropKind.Text]: 'string', [PropKind.Swap]: 'Snippet' }[prop.kind]};`);
  const names = [...valuePropsOf(plan).map((prop) => `${prop.key} = ${defaultOf(prop)}`), ...swapPropsOf(plan).map((prop) => prop.key), '...rest'];

  const attributes = plan.props.length === 0 ? element : `Own & Omit<${element}, keyof Own | 'children'>`;
  const own = plan.props.length === 0 ? [] : ['  type Own = {', ...indent(fields, 2), '  };', ''];
  const hasSwap = swapPropsOf(plan).length > 0;

  return [
    '<script lang="ts">',
    ...(hasSwap ? ["  import type { Snippet } from 'svelte';"] : []),
    `  import type { ${element.split('<')[0]} } from 'svelte/elements';`,
    ...imports.map((ref) => `  import ${ref.name} from '${ref.path}';`),
    '',
    ...own,
    `  let { ${names.join(', ')} }: ${attributes} = $props();`,
    '</script>'
  ];
}

export function emitSvelte(plan: Plan, resolve: Resolve, styling: Styling): Emit {
  const styles = stylesOf(plan, styling);
  const scope: Scope = { notes: [], owner: plan.name, plan, styles, resolve, imports: new Map() };
  const body = render(plan.root, scope, true);
  const imports = [...scope.imports.values()];
  const style = styles.css ? ['', '<style>', ...indent(styles.css.trimEnd().split('\n'), 1), '</style>'] : [];
  const lines = [...script(plan, imports), '', ...body, ...style];

  return { files: [{ path: `${plan.name}.svelte`, content: `${lines.join('\n')}\n` }], imports, notes: scope.notes };
}
